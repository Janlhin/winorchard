//! A private line to one other process: a named pipe that carries one line of text at a time. `elevated.rs` uses it to
//! talk to the administrator helper. Unlike files in a folder, a pipe has no path that another program could swap for
//! a link to somewhere else. Windows only.

use std::fs::File;
use std::io::{self, BufRead, BufReader, Write};
use std::os::windows::io::FromRawHandle;
use std::ptr::null;

use windows_sys::Win32::Foundation::{
    CloseHandle, ERROR_PIPE_CONNECTED, ERROR_PIPE_LISTENING, GetLastError, HANDLE, INVALID_HANDLE_VALUE,
};
use windows_sys::Win32::Storage::FileSystem::{FILE_FLAG_FIRST_PIPE_INSTANCE, PIPE_ACCESS_DUPLEX};
use windows_sys::Win32::System::Pipes::{
    ConnectNamedPipe, CreateNamedPipeW, PIPE_NOWAIT, PIPE_REJECT_REMOTE_CLIENTS, PIPE_TYPE_BYTE, PIPE_WAIT,
    SetNamedPipeHandleState,
};

const BUFFER_BYTES: u32 = 4096;

/// A pipe nobody has connected to yet.
pub struct Listener(HANDLE);

impl Listener {
    /// Fails when the name is taken, so nobody else can sit at this end. By Windows' default only this account and
    /// administrators may write to it.
    pub fn new(name: &str) -> io::Result<Self> {
        let path: Vec<u16> = format!(r"\\.\pipe\{name}").encode_utf16().chain([0]).collect();
        // SAFETY: `path` ends in a zero and outlives the call; null means default security.
        let handle = unsafe {
            CreateNamedPipeW(
                path.as_ptr(),
                PIPE_ACCESS_DUPLEX | FILE_FLAG_FIRST_PIPE_INSTANCE,
                PIPE_TYPE_BYTE | PIPE_NOWAIT | PIPE_REJECT_REMOTE_CLIENTS,
                1,
                BUFFER_BYTES,
                BUFFER_BYTES,
                0,
                null(),
            )
        };
        if handle == INVALID_HANDLE_VALUE {
            return Err(io::Error::last_os_error());
        }
        Ok(Self(handle))
    }

    /// Whether the other process has connected. Doesn't wait.
    pub fn is_connected(&self) -> io::Result<bool> {
        // SAFETY: the handle is open for as long as `self` lives; null is right for a pipe without overlapped work.
        let error = unsafe {
            ConnectNamedPipe(self.0, std::ptr::null_mut());
            GetLastError()
        };
        match error {
            ERROR_PIPE_CONNECTED => Ok(true),
            ERROR_PIPE_LISTENING => Ok(false),
            other => Err(io::Error::from_raw_os_error(other as i32)),
        }
    }

    /// The connected pipe. From here on, reading waits for the other side.
    pub fn into_line(self) -> io::Result<Line> {
        // SAFETY: the handle is open, and `File` becomes its only owner (`forget` skips our own closing).
        let file = unsafe {
            if SetNamedPipeHandleState(self.0, &PIPE_WAIT, null(), null()) == 0 {
                return Err(io::Error::last_os_error());
            }
            File::from_raw_handle(self.0)
        };
        std::mem::forget(self);
        Ok(Line(BufReader::new(file)))
    }
}

impl Drop for Listener {
    fn drop(&mut self) {
        // SAFETY: this is the only owner of the handle.
        unsafe { CloseHandle(self.0) };
    }
}

/// Closes when dropped; the other side then reads the end of the text.
pub struct Line(BufReader<File>);

impl Line {
    pub fn send(&mut self, text: &str) -> io::Result<()> {
        self.0.get_mut().write_all(format!("{text}\n").as_bytes())
    }

    /// Waits for the next line. An error when the other side has gone.
    pub fn receive(&mut self) -> io::Result<String> {
        let mut text = String::new();
        if self.0.read_line(&mut text)? == 0 {
            return Err(io::ErrorKind::UnexpectedEof.into());
        }
        Ok(text.trim_end().to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_name_belongs_to_whoever_took_it_first() {
        let name = format!("winorchard-test-taken-{}", std::process::id());
        let first = Listener::new(&name).unwrap();
        assert!(!first.is_connected().unwrap());
        assert!(Listener::new(&name).is_err());
    }

    #[test]
    fn lines_go_both_ways_until_one_side_leaves() {
        let name = format!("winorchard-test-line-{}", std::process::id());
        let listener = Listener::new(&name).unwrap();
        let mut other = File::options()
            .read(true)
            .write(true)
            .open(format!(r"\\.\pipe\{name}"))
            .unwrap();
        assert!(listener.is_connected().unwrap());
        let mut line = listener.into_line().unwrap();
        other.write_all("héllo\n".as_bytes()).unwrap();
        assert_eq!(line.receive().unwrap(), "héllo");
        line.send("A.A").unwrap();
        let mut answer = String::new();
        BufReader::new(other).read_line(&mut answer).unwrap();
        assert_eq!(answer, "A.A\n");
        assert!(line.receive().is_err(), "the other side has gone");
    }
}
