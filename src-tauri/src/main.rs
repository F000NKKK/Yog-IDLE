// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() -> tauri::Result<()> {
    if let Some(result) = yog_idle_tauri_lib::dispatch_profile_tool(std::env::args_os().skip(1)) {
        match result {
            Ok(code) => std::process::exit(code),
            Err(error) => {
                eprintln!("{error}");
                std::process::exit(1);
            }
        }
    }
    yog_idle_tauri_lib::run()
}
