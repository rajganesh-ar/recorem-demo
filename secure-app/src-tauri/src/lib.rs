//! Recorem Secure (demo): locks a Windows PC for a Recorem skills check or coding task.
//!
//! What it does, all in user mode (no drivers, no admin rights):
//! - kiosk window: full screen, always on top, no title bar, refocuses itself;
//! - blocks Windows key, Alt+Tab, Alt+Esc, Ctrl+Esc, Alt+F4 and Print Screen while locked
//!   (Ctrl+Alt+Del can't be blocked by any app; leaving is detected instead);
//! - hides its own window from screen capture and clears the clipboard;
//! - checks running programs for interview-help, AI, remote-control and screen-share tools,
//!   windows that hide themselves from screen capture (how live-answer overlays work),
//!   virtual machines, remote desktop, extra monitors and virtual audio devices.
//! It records no keystrokes, screen contents or files. Findings are signals for a human reviewer.

use serde::Serialize;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;
use sysinfo::{ProcessesToUpdate, System};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

static LOCKED: AtomicBool = AtomicBool::new(false);
static APP: OnceLock<AppHandle> = OnceLock::new();

/* ------------------------------------------------------------------ app list */

/// (name fragment, why, category). Matched case-insensitively against the program's file name.
const FLAGGED: &[(&str, &str, &str)] = &[
    // live interview-answer tools
    ("parakeet", "Live interview-answer tool", "ai_help"),
    ("finalround", "Live interview-answer tool", "ai_help"),
    ("final round", "Live interview-answer tool", "ai_help"),
    ("interviewcoder", "Live coding-answer tool", "ai_help"),
    ("interview coder", "Live coding-answer tool", "ai_help"),
    ("cluely", "Live answer overlay", "ai_help"),
    ("lockedin", "Live interview-answer tool", "ai_help"),
    ("interviewsolver", "Live interview-answer tool", "ai_help"),
    ("leetcodewizard", "Live coding-answer tool", "ai_help"),
    ("aiapply", "Interview-help tool", "ai_help"),
    ("verve", "Interview-help tool", "ai_help"),
    ("sensei", "Interview-help tool", "ai_help"),
    // general AI assistants
    ("chatgpt", "AI assistant", "ai"),
    ("claude.exe", "AI assistant", "ai"),
    ("perplexity", "AI assistant", "ai"),
    ("gemini", "AI assistant", "ai"),
    ("copilot", "AI assistant", "ai"),
    // remote control
    ("teamviewer", "Remote control", "remote"),
    ("anydesk", "Remote control", "remote"),
    ("rustdesk", "Remote control", "remote"),
    ("parsec", "Remote control", "remote"),
    ("remoting_host", "Remote control (Chrome Remote Desktop)", "remote"),
    ("screenconnect", "Remote control", "remote"),
    ("splashtop", "Remote control", "remote"),
    ("ultraviewer", "Remote control", "remote"),
    ("supremo", "Remote control", "remote"),
    ("quickassist", "Remote control (Quick Assist)", "remote"),
    ("vncserver", "Remote control", "remote"),
    ("tvnserver", "Remote control", "remote"),
    // screen sharing, recording and messaging
    ("zoom", "Meeting / screen sharing", "share"),
    ("ms-teams", "Meeting / screen sharing", "share"),
    ("teams.exe", "Meeting / screen sharing", "share"),
    ("discord", "Screen sharing / chat", "share"),
    ("skype", "Meeting / screen sharing", "share"),
    ("obs64", "Screen recording / streaming", "share"),
    ("obs32", "Screen recording / streaming", "share"),
    ("streamlabs", "Screen recording / streaming", "share"),
    ("loom", "Screen recording", "share"),
    ("sharex", "Screen capture", "share"),
    ("whatsapp", "Messaging", "share"),
    ("telegram", "Messaging", "share"),
];

#[derive(Serialize, Clone)]
struct Flag {
    pid: u32,
    name: String,
    why: String,
    category: String,
}

#[derive(Serialize)]
struct Scan {
    apps: Vec<Flag>,
    hidden: Vec<Flag>,
    vm: Option<String>,
    remote: bool,
    monitors: i32,
    audio: Vec<String>,
    host: String,
    os: String,
}

fn flag_for(name: &str) -> Option<(&'static str, &'static str)> {
    let n = name.to_lowercase();
    if n.starts_with("recorem") {
        return None;
    }
    FLAGGED.iter().find(|(frag, _, _)| n.contains(frag)).map(|(_, why, cat)| (*why, *cat))
}

/* --------------------------------------------------------------- the checks */

#[tauri::command]
fn scan() -> Scan {
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    let me = std::process::id();
    let mut names: HashMap<u32, String> = HashMap::new();
    let mut apps: Vec<Flag> = Vec::new();
    let mut seen: Vec<String> = Vec::new();
    for (pid, p) in sys.processes() {
        let name = p.name().to_string_lossy().to_string();
        names.insert(pid.as_u32(), name.clone());
        if pid.as_u32() == me {
            continue;
        }
        if let Some((why, cat)) = flag_for(&name) {
            // one row per program, not per helper process
            let key = name.to_lowercase();
            if !seen.contains(&key) {
                seen.push(key);
                apps.push(Flag { pid: pid.as_u32(), name, why: why.into(), category: cat.into() });
            }
        }
    }
    let hidden = hidden_windows(me, &names);
    Scan {
        apps,
        hidden,
        vm: virtual_machine(),
        remote: remote_session(),
        monitors: monitors(),
        audio: virtual_audio(),
        host: std::env::var("COMPUTERNAME").unwrap_or_else(|_| "this PC".into()),
        os: System::long_os_version().unwrap_or_else(|| "Windows".into()),
    }
}

/// Close the listed programs (every process with the same name), after the candidate agreed.
#[tauri::command]
fn close_apps(names: Vec<String>) -> Vec<String> {
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    let want: Vec<String> = names.iter().map(|n| n.to_lowercase()).collect();
    let mut closed = Vec::new();
    for (_, p) in sys.processes() {
        let n = p.name().to_string_lossy().to_string();
        if want.contains(&n.to_lowercase()) && p.kill() && !closed.contains(&n) {
            closed.push(n);
        }
    }
    closed
}

#[cfg(windows)]
fn hidden_windows(me: u32, names: &HashMap<u32, String>) -> Vec<Flag> {
    use windows::core::BOOL;
    use windows::Win32::Foundation::{HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, GetWindowDisplayAffinity, GetWindowThreadProcessId, IsWindowVisible};

    unsafe extern "system" fn each(hwnd: HWND, lp: LPARAM) -> BOOL {
        let out = &mut *(lp.0 as *mut Vec<(u32, u32)>);
        if IsWindowVisible(hwnd).as_bool() {
            let mut aff: u32 = 0;
            if GetWindowDisplayAffinity(hwnd, &mut aff).is_ok() && aff != 0 {
                let mut pid: u32 = 0;
                GetWindowThreadProcessId(hwnd, Some(&mut pid));
                out.push((pid, aff));
            }
        }
        BOOL(1)
    }
    let mut found: Vec<(u32, u32)> = Vec::new();
    unsafe {
        let _ = EnumWindows(Some(each), LPARAM(&mut found as *mut _ as isize));
    }
    let mut out: Vec<Flag> = Vec::new();
    for (pid, _) in found {
        if pid == me || out.iter().any(|f| f.pid == pid) {
            continue;
        }
        let name = names.get(&pid).cloned().unwrap_or_else(|| format!("process {pid}"));
        out.push(Flag { pid, name, why: "Window hidden from screen capture".into(), category: "hidden".into() });
    }
    out
}
#[cfg(not(windows))]
fn hidden_windows(_: u32, _: &HashMap<u32, String>) -> Vec<Flag> {
    Vec::new()
}

#[cfg(windows)]
fn virtual_machine() -> Option<String> {
    use winreg::enums::HKEY_LOCAL_MACHINE;
    use winreg::RegKey;
    let bios = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey("HARDWARE\\DESCRIPTION\\System\\BIOS").ok()?;
    let maker: String = bios.get_value("SystemManufacturer").unwrap_or_default();
    let product: String = bios.get_value("SystemProductName").unwrap_or_default();
    let both = format!("{maker} {product}");
    let l = both.to_lowercase();
    let vm = ["vmware", "virtualbox", "innotek", "qemu", "kvm", "xen", "parallels", "virtual machine", "bochs", "amazon ec2", "google compute"];
    if vm.iter().any(|k| l.contains(k)) {
        Some(both.trim().to_string())
    } else {
        None
    }
}
#[cfg(not(windows))]
fn virtual_machine() -> Option<String> {
    None
}

#[cfg(windows)]
fn remote_session() -> bool {
    use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_REMOTESESSION};
    unsafe { GetSystemMetrics(SM_REMOTESESSION) != 0 }
}
#[cfg(not(windows))]
fn remote_session() -> bool {
    false
}

#[cfg(windows)]
fn monitors() -> i32 {
    use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_CMONITORS};
    unsafe { GetSystemMetrics(SM_CMONITORS) }
}
#[cfg(not(windows))]
fn monitors() -> i32 {
    1
}

/// Active audio devices whose names point to virtual or loopback drivers.
#[cfg(windows)]
fn virtual_audio() -> Vec<String> {
    use winreg::enums::{HKEY_LOCAL_MACHINE, KEY_READ};
    use winreg::RegKey;
    const NAME: &str = "{a45c254e-df1c-4efd-8020-67d146a850e0},2";
    const DRIVER: &str = "{b3f8fa53-0004-438e-9003-51a46e139bfc},6";
    let pat = ["vb-audio", "voicemeeter", "cable", "virtual", "loopback", "blackhole", "soundflower", "voicemod", "krisp", "audio router"];
    let mut out = Vec::new();
    let root = RegKey::predef(HKEY_LOCAL_MACHINE);
    for kind in ["Render", "Capture"] {
        let path = format!("SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\MMDevices\\Audio\\{kind}");
        let Ok(k) = root.open_subkey_with_flags(&path, KEY_READ) else { continue };
        for id in k.enum_keys().flatten() {
            let Ok(dev) = k.open_subkey_with_flags(&id, KEY_READ) else { continue };
            let state: u32 = dev.get_value("DeviceState").unwrap_or(0);
            if state != 1 {
                continue; // only active devices
            }
            let Ok(props) = dev.open_subkey_with_flags("Properties", KEY_READ) else { continue };
            let name: String = props.get_value(NAME).unwrap_or_default();
            let driver: String = props.get_value(DRIVER).unwrap_or_default();
            let both = format!("{driver} {name}").to_lowercase();
            if pat.iter().any(|p| both.contains(p)) {
                let label = format!("{} ({})", if driver.is_empty() { &name } else { &driver }, if kind == "Render" { "output" } else { "input" });
                if !out.contains(&label) {
                    out.push(label);
                }
            }
        }
    }
    out
}
#[cfg(not(windows))]
fn virtual_audio() -> Vec<String> {
    Vec::new()
}

/* ----------------------------------------------------------------- lockdown */

#[derive(Serialize, Clone)]
struct Blocked {
    key: String,
}

#[cfg(windows)]
mod hook {
    use super::{Blocked, APP, LOCKED};
    use std::sync::atomic::Ordering;
    use tauri::Emitter;
    use windows::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_CONTROL, VK_ESCAPE, VK_F4, VK_LWIN, VK_RWIN, VK_SNAPSHOT, VK_TAB};
    use windows::Win32::UI::WindowsAndMessaging::{CallNextHookEx, DispatchMessageW, GetMessageW, SetWindowsHookExW, TranslateMessage, HC_ACTION, KBDLLHOOKSTRUCT, LLKHF_ALTDOWN, MSG, WH_KEYBOARD_LL, WM_KEYDOWN, WM_SYSKEYDOWN};

    unsafe extern "system" fn proc_(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        if code == HC_ACTION as i32 && LOCKED.load(Ordering::Relaxed) {
            let k = &*(lparam.0 as *const KBDLLHOOKSTRUCT);
            let vk = k.vkCode as u16;
            let alt = (k.flags.0 & LLKHF_ALTDOWN.0) != 0;
            let ctrl = GetAsyncKeyState(VK_CONTROL.0 as i32) < 0;
            let name = if vk == VK_LWIN.0 || vk == VK_RWIN.0 {
                Some("Windows key")
            } else if vk == VK_TAB.0 && alt {
                Some("Alt+Tab")
            } else if vk == VK_ESCAPE.0 && alt {
                Some("Alt+Esc")
            } else if vk == VK_ESCAPE.0 && ctrl {
                Some("Ctrl+Esc")
            } else if vk == VK_F4.0 && alt {
                Some("Alt+F4")
            } else if vk == VK_SNAPSHOT.0 {
                Some("Print Screen")
            } else {
                None
            };
            if let Some(n) = name {
                let down = wparam.0 as u32 == WM_KEYDOWN || wparam.0 as u32 == WM_SYSKEYDOWN;
                if down {
                    if let Some(app) = APP.get() {
                        let _ = app.emit("blocked-key", Blocked { key: n.into() });
                    }
                }
                return LRESULT(1); // swallow the key
            }
        }
        CallNextHookEx(None, code, wparam, lparam)
    }

    /// Low-level keyboard hook on its own thread with a message loop. Only acts while LOCKED.
    pub fn install() {
        std::thread::spawn(|| unsafe {
            let module = GetModuleHandleW(None).ok();
            if SetWindowsHookExW(WH_KEYBOARD_LL, Some(proc_), module.map(|m| m.into()), 0).is_err() {
                eprintln!("[secure] keyboard hook failed");
                return;
            }
            let mut msg = MSG::default();
            while GetMessageW(&mut msg, None, 0, 0).as_bool() {
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
        });
    }
}

#[cfg(windows)]
fn protect_window(w: &WebviewWindow, on: bool) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE, WDA_NONE};
    if let Ok(h) = w.hwnd() {
        let hwnd = HWND(h.0 as _);
        unsafe {
            let _ = SetWindowDisplayAffinity(hwnd, if on { WDA_EXCLUDEFROMCAPTURE } else { WDA_NONE });
        }
    }
}
#[cfg(not(windows))]
fn protect_window(_: &WebviewWindow, _: bool) {}

#[cfg(windows)]
fn clear_clipboard() {
    use windows::Win32::System::DataExchange::{CloseClipboard, EmptyClipboard, OpenClipboard};
    unsafe {
        if OpenClipboard(None).is_ok() {
            let _ = EmptyClipboard();
            let _ = CloseClipboard();
        }
    }
}
#[cfg(not(windows))]
fn clear_clipboard() {}

/// Turn kiosk lockdown on or off.
#[tauri::command]
fn lock(app: AppHandle, on: bool) -> Result<(), String> {
    let w = app.get_webview_window("main").ok_or("no window")?;
    LOCKED.store(on, Ordering::Relaxed);
    w.set_decorations(!on).map_err(|e| e.to_string())?;
    w.set_always_on_top(on).map_err(|e| e.to_string())?;
    w.set_skip_taskbar(on).map_err(|e| e.to_string())?;
    w.set_fullscreen(on).map_err(|e| e.to_string())?;
    w.set_resizable(!on).map_err(|e| e.to_string())?;
    protect_window(&w, on);
    if on {
        clear_clipboard();
        let _ = w.set_focus();
    }
    Ok(())
}

#[tauri::command]
fn locked() -> bool {
    LOCKED.load(Ordering::Relaxed)
}

/// Leave the app (the page reports "left secure mode" first).
#[tauri::command]
fn quit(app: AppHandle) {
    LOCKED.store(false, Ordering::Relaxed);
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let _ = APP.set(app.handle().clone());
            #[cfg(windows)]
            hook::install();
            Ok(())
        })
        .on_window_event(|window, event| {
            if !LOCKED.load(Ordering::Relaxed) {
                return;
            }
            match event {
                // keep the test in front; tell the page so it can note it
                tauri::WindowEvent::Focused(false) => {
                    let _ = window.emit("focus-lost", ());
                    let w = window.clone();
                    std::thread::spawn(move || {
                        std::thread::sleep(std::time::Duration::from_millis(150));
                        let _ = w.set_focus();
                    });
                }
                // closing goes through the page's "leave secure mode" step
                tauri::WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    let _ = window.emit("close-requested", ());
                }
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![scan, close_apps, lock, locked, quit])
        .run(tauri::generate_context!())
        .expect("error while running Recorem Secure");
}

/// `recorem-secure --scan` prints the PC check as JSON (for testing; no window, no lockdown).
pub fn scan_json() -> String {
    serde_json::to_string_pretty(&scan()).unwrap_or_default()
}
