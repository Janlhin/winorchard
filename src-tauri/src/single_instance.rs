//! Lets WinOrchard open only once: a second start brings the open window to the front and closes itself. Two copies
//! could otherwise run updates at the same time. Windows-only. Used by `main.rs`.
//!
//! The first copy owns a named Windows event. A second copy finds that name taken and signals the event; the first
//! waits for the signal on its own thread, which uses no CPU.

use std::ptr::null;

use tauri::{AppHandle, Manager};
use windows_sys::Win32::Foundation::{CloseHandle, ERROR_ALREADY_EXISTS, GetLastError, HANDLE, WAIT_OBJECT_0};
use windows_sys::Win32::System::Threading::{CreateEventW, INFINITE, SetEvent, WaitForSingleObject};
use windows_sys::Win32::UI::WindowsAndMessaging::{ASFW_ANY, AllowSetForegroundWindow};

/// `Local\` keeps the name to this Windows sign-in, so two people on one PC can each open WinOrchard.
/// Development builds have their own name, so they can run beside the installed app.
#[cfg(not(debug_assertions))]
const EVENT_NAME: &str = r"Local\app.winorchard.show";
#[cfg(debug_assertions)]
const EVENT_NAME: &str = r"Local\app.winorchard.dev.show";

/// Must match the window's label in `capabilities/default.json` (Tauri's default).
const MAIN_WINDOW: &str = "main";

/// Proof that this is the only open copy. Windows frees the name when the app closes, even after a crash.
pub struct SingleInstance {
    event: HANDLE,
}

// SAFETY: Windows event handles may be used from any thread.
unsafe impl Send for SingleInstance {}

/// Claims the name for this copy. `None` means WinOrchard is already open, and that copy was told to show itself.
pub fn claim() -> Option<SingleInstance> {
    claim_name(EVENT_NAME)
}

fn claim_name(name: &str) -> Option<SingleInstance> {
    let wide_name: Vec<u16> = name.encode_utf16().chain([0]).collect();
    // SAFETY: `wide_name` ends in a zero and outlives the call; null means default security.
    let (event, error) = unsafe {
        // Resets itself after each wait (0) and starts unsignaled (0).
        let event = CreateEventW(null(), 0, 0, wide_name.as_ptr());
        (event, GetLastError())
    };
    let instance = SingleInstance { event };
    if event.is_null() || error != ERROR_ALREADY_EXISTS {
        // Without an event (Windows refused it) the app still opens; it just can't notice a second copy.
        return Some(instance);
    }
    // SAFETY: the handle is open until `instance` is dropped. Windows only lets the program the user just started
    // hand over the foreground, so this copy passes that right on before it closes.
    unsafe {
        AllowSetForegroundWindow(ASFW_ANY);
        SetEvent(event);
    }
    None
}

impl SingleInstance {
    /// Brings the window to the front each time another copy is started, for as long as the app runs.
    pub fn show_window_on_signal(self, app: AppHandle) {
        std::thread::spawn(move || {
            while self.wait(INFINITE) {
                show_main_window(&app);
            }
        });
    }

    /// True when another copy signaled within `milliseconds`.
    fn wait(&self, milliseconds: u32) -> bool {
        // SAFETY: the handle is open for as long as `self` lives; a null one makes the wait fail at once.
        unsafe { WaitForSingleObject(self.event, milliseconds) == WAIT_OBJECT_0 }
    }
}

impl Drop for SingleInstance {
    fn drop(&mut self) {
        // SAFETY: this is the only owner of the handle.
        unsafe { CloseHandle(self.event) };
    }
}

fn show_main_window(app: &AppHandle) {
    let Some(window) = app.get_webview_window(MAIN_WINDOW) else {
        return;
    };
    // Each step is best effort: a window that can't take the focus is still open.
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_second_copy_is_refused_and_signals_the_first() {
        let name = format!(r"Local\app.winorchard.test.{}", std::process::id());
        let first = claim_name(&name).expect("the first copy opens");
        assert!(!first.wait(0));

        assert!(claim_name(&name).is_none());
        assert!(first.wait(0));

        drop(first);
        assert!(
            claim_name(&name).is_some(),
            "the name is free once the first copy closes"
        );
    }
}
