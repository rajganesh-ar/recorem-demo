// Hide the console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if std::env::args().any(|a| a == "--scan") {
        println!("{}", recorem_secure_lib::scan_json());
        return;
    }
    recorem_secure_lib::run()
}
