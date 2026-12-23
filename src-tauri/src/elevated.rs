//! One PowerShell process with administrator rights for a whole batch: Windows asks once (one UAC prompt) instead of
//! once per installer. Windows only.
//!
//! Safety: the apps it may update are fixed when it starts. They travel inside the script itself as base64 data
//! (never pasted in as code), and Windows shows the prompt for that exact script. WinOrchard then only says which of
//! those apps to do next, through numbered files in a work folder; an id outside the list is refused. It can only
//! update, never install, and it quits when WinOrchard closes (it watches WinOrchard's process id).
//!
//! `delete_shared_shortcuts` asks separately, and its script only deletes shortcuts in Windows' two shared folders.

use std::collections::HashSet;
use std::ffi::OsStr;
use std::fs;
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, Instant};

use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64;
use serde::{Deserialize, Serialize};
use windows_sys::Win32::Foundation::{CloseHandle, GetLastError, HANDLE, WAIT_OBJECT_0};
use windows_sys::Win32::System::Threading::WaitForSingleObject;
use windows_sys::Win32::UI::Shell::{SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW, ShellExecuteExW};
use windows_sys::Win32::UI::WindowsAndMessaging::SW_HIDE;

use crate::winget::{Outcome, Package, errors};
use crate::{app_info, debug, powershell};

/// Windows' "the user said No" error from the UAC prompt.
const ERROR_CANCELLED: u32 = 1223;
/// Importing winget's module takes a few seconds; after this long the helper is given up on.
const READY_TIMEOUT: Duration = Duration::from_secs(60);
/// Deleting a few shortcuts takes a moment; PowerShell's own start is most of it.
const DELETE_TIMEOUT_MS: u32 = 60_000;
const POLL_INTERVAL: Duration = Duration::from_millis(250);
/// The longest winget id the helper accepts (winget's own limit is 128).
const MAX_ID_LENGTH: usize = 128;

/// How asking for administrator rights ended.
pub enum Start {
    Ready(Helper),
    /// The user said No (or closed the prompt).
    Declined,
    Failed(String),
}

pub struct Helper {
    dir: PathBuf,
    process: ProcessHandle,
    allowed: HashSet<String>,
    next_job: u32,
}

/// The helper's process handle. Only this module uses it, from one thread at a time.
struct ProcessHandle(HANDLE);
unsafe impl Send for ProcessHandle {}

impl ProcessHandle {
    fn has_exited(&self) -> bool {
        unsafe { WaitForSingleObject(self.0, 0) == WAIT_OBJECT_0 }
    }
}

impl Drop for ProcessHandle {
    fn drop(&mut self) {
        unsafe { CloseHandle(self.0) };
    }
}

/// One allowed app as the script receives it.
#[derive(Serialize)]
#[serde(rename_all = "PascalCase")]
struct Allowed<'a> {
    id: &'a str,
    source: &'a str,
}

/// What the helper writes for each job.
#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct RawResult {
    status: String,
    reboot: bool,
    message: Option<String>,
    code: Option<String>,
    /// The installer's own exit code; 0 when it had none.
    exit: Option<u32>,
}

/// Only plain winget ids from the winget catalog go to the helper: letters, digits and `. _ + -`.
pub fn can_cover(package: &Package) -> bool {
    let id = &package.id;
    let plain = id.len() <= MAX_ID_LENGTH
        && id.chars().next().is_some_and(|c| c.is_ascii_alphanumeric())
        && id.chars().all(|c| c.is_ascii_alphanumeric() || "._+-".contains(c));
    plain && package.source.eq_ignore_ascii_case("winget")
}

impl Helper {
    /// Shows the UAC prompt and waits until the helper is ready. Blocks: call it from a worker thread.
    pub fn start(packages: &[Package]) -> Start {
        let allowed: Vec<Allowed> = packages
            .iter()
            .filter(|p| can_cover(p))
            .map(|p| Allowed {
                id: &p.id,
                source: &p.source,
            })
            .collect();
        if allowed.is_empty() {
            return Start::Failed("No apps the helper can update".into());
        }
        let dir = app_info::data_dir().join("elevated").join(unique_name());
        if let Err(error) = fs::create_dir_all(&dir) {
            return Start::Failed(error.to_string());
        }
        let script = helper_script(&allowed, &dir);
        let process = match run_as_administrator(&script) {
            Ok(process) => process,
            Err(start) => {
                let _ = fs::remove_dir_all(&dir);
                return start;
            }
        };
        let ids = allowed.iter().map(|a| a.id.to_string()).collect();
        wait_until_ready(dir, process, ids)
    }

    /// True when it stopped by itself, such as when an installer closed every PowerShell.
    pub fn has_ended(&self) -> bool {
        self.process.has_exited()
    }

    pub fn covers(&self, id: &str) -> bool {
        self.allowed.contains(id)
    }

    /// Asks the helper to update one app and waits for the result. Blocks: call it from a worker thread.
    pub fn update(&mut self, id: &str) -> Outcome {
        self.next_job += 1;
        let name = format!("{:05}", self.next_job);
        let job = self.dir.join(format!("{name}.job"));
        let result = self.dir.join(format!("{name}.result"));
        let staged = self.dir.join(format!("{name}.job.tmp"));
        // Written under another name first, so the helper never reads a half-written job.
        if let Err(error) = fs::write(&staged, id).and_then(|_| fs::rename(&staged, &job)) {
            return failure(format!("Couldn't hand the app to the administrator helper: {error}"));
        }

        let started = Instant::now();
        while !result.exists() {
            if self.process.has_exited() {
                return failure("The administrator helper stopped unexpectedly.".into());
            }
            thread::sleep(POLL_INTERVAL);
        }
        let outcome = read_result(&result);
        let _ = fs::remove_file(&result);
        let seconds = started.elapsed().as_secs_f64();
        debug::log(&format!(
            "[admin] update {id}: {} in {seconds:.1} s",
            describe(&outcome)
        ));
        if !outcome.success {
            debug::problem(&format!("[admin] update {id}: {}", outcome.message));
        }
        outcome
    }
}

impl Drop for Helper {
    /// Tells the helper to quit, then removes its work folder once it has.
    fn drop(&mut self) {
        let _ = fs::write(self.dir.join("quit"), "1");
        let dir = self.dir.clone();
        let process = std::mem::replace(&mut self.process, ProcessHandle(std::ptr::null_mut()));
        thread::spawn(move || {
            let deadline = Instant::now() + Duration::from_secs(10);
            while !process.has_exited() && Instant::now() < deadline {
                thread::sleep(POLL_INTERVAL);
            }
            let _ = fs::remove_dir_all(dir);
        });
        debug::log("Administrator helper closed");
    }
}

fn wait_until_ready(dir: PathBuf, process: ProcessHandle, allowed: HashSet<String>) -> Start {
    let ready_file = dir.join("ready");
    let started = Instant::now();
    while !ready_file.exists() {
        if process.has_exited() || started.elapsed() > READY_TIMEOUT {
            let _ = fs::remove_dir_all(&dir);
            return Start::Failed("The administrator helper didn't start".into());
        }
        thread::sleep(POLL_INTERVAL);
    }
    let is_admin = fs::read_to_string(&ready_file)
        .unwrap_or_default()
        .trim()
        .eq_ignore_ascii_case("true");
    let seconds = started.elapsed().as_secs_f64();
    debug::log(&format!(
        "Administrator helper ready for {} apps in {seconds:.1} s (administrator: {is_admin})",
        allowed.len()
    ));
    Start::Ready(Helper {
        dir,
        process,
        allowed,
        next_job: 0,
    })
}

fn read_result(file: &Path) -> Outcome {
    let text = fs::read_to_string(file).unwrap_or_default();
    // PowerShell's Set-Content -Encoding utf8 starts the file with a byte-order mark.
    let Ok(raw) = serde_json::from_str::<RawResult>(text.trim_start_matches('\u{feff}')) else {
        return failure("The administrator helper gave an answer WinOrchard couldn't read.".into());
    };
    let code = raw.code.filter(|c| !c.is_empty());
    if raw.status == "Ok" {
        return Outcome {
            success: true,
            message: String::new(),
            restart_needed: raw.reboot,
            code: None,
        };
    }
    let message = if raw.status == "Refused" {
        raw.message.unwrap_or_default()
    } else {
        errors::explain(&raw.status, code.as_deref(), raw.exit, raw.message.as_deref())
    };
    Outcome {
        success: false,
        message,
        restart_needed: raw.reboot,
        code,
    }
}

fn failure(message: String) -> Outcome {
    Outcome {
        success: false,
        message,
        restart_needed: false,
        code: None,
    }
}

fn describe(outcome: &Outcome) -> String {
    match (outcome.success, outcome.restart_needed) {
        (true, true) => "Ok (restart needed)".into(),
        (true, false) => "Ok".into(),
        (false, _) => "not done".into(),
    }
}

/// Deletes shortcuts from the desktop and Start menu that all accounts share, after one UAC prompt. If the user says No,
/// they stay. Blocks: call it from a worker thread.
pub fn delete_shared_shortcuts(files: &[PathBuf]) {
    let Ok(process) = run_as_administrator(&delete_script(files)) else {
        return;
    };
    // SAFETY: the handle stays open until `process` is dropped.
    unsafe { WaitForSingleObject(process.0, DELETE_TIMEOUT_MS) };
    for file in files {
        if file.exists() {
            debug::problem(&format!("The shared shortcut {} is still there", file.display()));
        } else {
            debug::log(&format!("Removed the new shared shortcut {}", file.display()));
        }
    }
}

/// The list goes in as base64, one path per line. The script checks each path itself: only a shortcut inside the
/// shared desktop or Start menu is deleted, then its folder if that is empty.
fn delete_script(files: &[PathBuf]) -> String {
    let list: Vec<_> = files.iter().map(|file| file.to_string_lossy()).collect();
    format!(
        "$roots=@('CommonDesktopDirectory','CommonStartMenu' | ForEach-Object {{[Environment]::GetFolderPath($_)+'\\'}});\
         $files=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('{}')) -split \"`n\";\
         foreach($file in $files){{\
          $path=[IO.Path]::GetFullPath($file);\
          $shared=$roots | Where-Object {{$path.StartsWith($_,'OrdinalIgnoreCase')}};\
          if(-not $shared -or [IO.Path]::GetExtension($path) -notin '.lnk','.url'){{continue}};\
          Remove-Item -LiteralPath $path -Force -EA SilentlyContinue;\
          $folder=Split-Path $path;\
          if((Split-Path $folder -Leaf) -notin 'Programs','Start Menu','Desktop' -and -not (Get-ChildItem -LiteralPath $folder -Force)){{\
           Remove-Item -LiteralPath $folder -EA SilentlyContinue}}\
         }}",
        BASE64.encode(list.join("\n"))
    )
}

/// The helper's script. Data (the allow-list, the folder) goes in as base64 and is decoded inside the script, so
/// nothing in an app's id or a folder name can change what the script does.
fn helper_script(allowed: &[Allowed], dir: &Path) -> String {
    let encode = |text: &str| BASE64.encode(text.as_bytes());
    let allowed_json = serde_json::to_string(allowed).unwrap_or_default();
    format!(
        "$ErrorActionPreference='Stop';Import-Module Microsoft.WinGet.Client;\
         function D($s){{[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($s))}};\
         $allowed=@(ConvertFrom-Json (D '{allowed}'));$dir=D '{dir}';$parent={parent};\
         Set-Content (Join-Path $dir 'ready') ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator);\
         while($true){{\
          if(-not (Get-Process -Id $parent -EA SilentlyContinue)){{break}};\
          if(Test-Path (Join-Path $dir 'quit')){{break}};\
          $job=Get-ChildItem $dir -Filter *.job | Sort-Object Name | Select-Object -First 1;\
          if(-not $job){{Start-Sleep -Milliseconds 250;continue}};\
          $n=$job.BaseName;$id=(Get-Content $job.FullName -Raw).Trim();Remove-Item $job.FullName;\
          $out=[ordered]@{{Status='Refused';Reboot=$false;Message='Not in this batch';Code='';Exit=0}};\
          $a=$allowed | Where-Object {{$_.Id -ceq $id}} | Select-Object -First 1;\
          if($a){{try{{$h=@{{Id=$a.Id;MatchOption='Equals';Mode='Silent'}};if($a.Source){{$h.Source=$a.Source}};\
           $r=Update-WinGetPackage @h;$out.Status=[string]$r.Status;$out.Reboot=[bool]$r.RebootRequired;\
           $out.Exit=[uint32]$r.InstallerErrorCode;$out.Message=[string]$r.ExtendedErrorCode.Message;\
           if($r.ExtendedErrorCode){{$out.Code='0x{{0:X8}}' -f $r.ExtendedErrorCode.HResult}}\
          }}catch{{$out.Status='Error';$out.Message=$_.Exception.Message}}}};\
          $tmp=Join-Path $dir \"$n.tmp\";($out|ConvertTo-Json -Compress)|Set-Content $tmp -Encoding utf8;\
          Move-Item $tmp (Join-Path $dir \"$n.result\")\
         }}",
        allowed = encode(&allowed_json),
        dir = encode(&dir.to_string_lossy()),
        parent = std::process::id(),
    )
}

/// Starts PowerShell with "Run as administrator", which shows the UAC prompt.
fn run_as_administrator(script: &str) -> Result<ProcessHandle, Start> {
    // -EncodedCommand takes the script as base64 of UTF-16LE.
    let utf16: Vec<u8> = script.encode_utf16().flat_map(u16::to_le_bytes).collect();
    let parameters = format!(
        "-NoProfile -NonInteractive -WindowStyle Hidden -EncodedCommand {}",
        BASE64.encode(utf16)
    );
    let file = wide(powershell::executable().as_os_str());
    let verb = wide(OsStr::new("runas"));
    let parameters = wide(OsStr::new(&parameters));

    // SAFETY: an all-zero SHELLEXECUTEINFOW is valid (null pointers, no flags); the strings outlive the call.
    let mut info: SHELLEXECUTEINFOW = unsafe { std::mem::zeroed() };
    info.cbSize = std::mem::size_of::<SHELLEXECUTEINFOW>() as u32;
    info.fMask = SEE_MASK_NOCLOSEPROCESS;
    info.lpVerb = verb.as_ptr();
    info.lpFile = file.as_ptr();
    info.lpParameters = parameters.as_ptr();
    info.nShow = SW_HIDE;

    if unsafe { ShellExecuteExW(&mut info) } != 0 && !info.hProcess.is_null() {
        return Ok(ProcessHandle(info.hProcess));
    }
    let error = unsafe { GetLastError() };
    if error == ERROR_CANCELLED {
        debug::log("Administrator helper: the user said No to the Windows prompt");
        return Err(Start::Declined);
    }
    debug::problem(&format!("Administrator helper failed to start (error {error})"));
    Err(Start::Failed(format!("Windows error {error}")))
}

/// A null-terminated UTF-16 string, as Windows' API wants.
fn wide(text: &OsStr) -> Vec<u16> {
    text.encode_wide().chain(std::iter::once(0)).collect()
}

/// A folder name no other batch uses: the time in nanoseconds and WinOrchard's process id.
fn unique_name() -> String {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    format!("{nanos:x}-{}", std::process::id())
}

#[cfg(test)]
impl Helper {
    /// A helper played by a test: `process` stands in for PowerShell, and the test writes the results into `dir`.
    pub fn for_test(dir: &Path, process: std::process::Child, id: &str) -> Self {
        use std::os::windows::io::IntoRawHandle;
        Helper {
            dir: dir.into(),
            process: ProcessHandle(process.into_raw_handle()),
            allowed: HashSet::from([id.to_string()]),
            next_job: 0,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn package(id: &str, source: &str) -> Package {
        Package {
            name: id.into(),
            id: id.into(),
            version: "1".into(),
            available: Some("2".into()),
            source: source.into(),
        }
    }

    #[test]
    fn only_plain_winget_ids_go_to_the_helper() {
        assert!(can_cover(&package("OBSProject.OBSStudio", "winget")));
        assert!(can_cover(&package("Notepad++.Notepad++", "winget")));
        assert!(!can_cover(&package("9NCBCSZSJRSB", "msstore")));
        assert!(!can_cover(&package("Evil;Remove-Item", "winget")));
        assert!(!can_cover(&package(".Hidden", "winget")));
        assert!(!can_cover(&package(&"A".repeat(MAX_ID_LENGTH + 1), "winget")));
    }

    #[test]
    fn results_are_read_through_the_byte_order_mark() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("00001.result");
        fs::write(
            &file,
            "\u{feff}{\"Status\":\"InstallError\",\"Reboot\":false,\"Message\":\"\",\"Code\":\"0x8A15005F\"}",
        )
        .unwrap();
        let outcome = read_result(&file);
        assert!(!outcome.success);
        assert!(outcome.message.contains("install folder"));
    }

    #[test]
    fn a_refusal_keeps_the_helpers_own_words() {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("00001.result");
        fs::write(
            &file,
            r#"{"Status":"Refused","Reboot":false,"Message":"Not in this batch","Code":""}"#,
        )
        .unwrap();
        assert_eq!(read_result(&file).message, "Not in this batch");
    }

    #[test]
    fn the_delete_script_refuses_everything_but_shared_shortcuts() {
        let folder = tempfile::tempdir().unwrap();
        let shared = folder.path().join("Shared").join("Programs");
        let app = shared.join("App");
        fs::create_dir_all(&app).unwrap();
        let elsewhere = folder.path().join("Mine.lnk");
        let (link, document) = (app.join("App's [1].lnk"), shared.join("Notes.txt"));
        for file in [&elsewhere, &link, &document] {
            fs::write(file, "").unwrap();
        }
        let sideways = shared.join(r"..\..\Mine.lnk");
        let script = delete_script(&[elsewhere.clone(), sideways, document.clone(), link]);
        assert!(!script.contains("Mine.lnk"), "paths travel as base64");
        // The real script, with this test's folder in place of Windows' shared ones.
        let (_, rest) = script.split_once(';').unwrap();
        let shared_root = folder.path().join("Shared").display().to_string();
        powershell::run(
            &format!("$roots=@([IO.Path]::GetFullPath($env:SHARED)+'\\');{rest}"),
            &[("SHARED", &shared_root)],
        )
        .unwrap();
        assert!(elsewhere.exists() && document.exists());
        assert!(!app.exists(), "the shortcut and its empty folder are gone");
    }

    /// Runs the real script, without administrator rights and with a made-up update in place of winget's.
    #[test]
    fn the_helper_says_how_an_update_ended() {
        let update = "function Update-WinGetPackage($Id,$MatchOption,$Mode,$Source){\
            [pscustomobject]@{Status='InstallError';RebootRequired=$false;InstallerErrorCode=[uint32]1603;\
            ExtendedErrorCode=[Runtime.InteropServices.COMException]::new('',0x8A150049)}}";
        let folder = tempfile::tempdir().unwrap();
        let allowed = [Allowed {
            id: "A.A",
            source: "winget",
        }];
        let script = helper_script(&allowed, folder.path()).replace("Import-Module Microsoft.WinGet.Client", update);
        fs::write(folder.path().join("00001.job"), "A.A").unwrap();
        fs::write(folder.path().join("00002.job"), "Not.Allowed").unwrap();
        let helper = thread::spawn(move || powershell::run(&script, &[]));
        let last = folder.path().join("00002.result");
        let started = Instant::now();
        while !last.exists() && started.elapsed() < READY_TIMEOUT {
            thread::sleep(POLL_INTERVAL);
        }
        fs::write(folder.path().join("quit"), "1").unwrap();
        helper.join().unwrap().unwrap();
        assert_eq!(
            read_result(&folder.path().join("00001.result")).message,
            "The installer reported an error. (0x8A150049, exit code 1603)"
        );
        assert_eq!(read_result(&last).message, "Not in this batch");
    }

    #[test]
    fn the_script_carries_data_only_as_base64() {
        let allowed = [Allowed {
            id: "A.B",
            source: "winget",
        }];
        let script = helper_script(&allowed, Path::new(r"C:\x';Remove-Item C:\"));
        assert!(!script.contains("Remove-Item C:"));
        assert!(!script.contains("A.B"));
    }
}
