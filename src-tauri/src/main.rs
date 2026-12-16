#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};

struct WatchState(Mutex<Option<RecommendedWatcher>>);

struct PendingFile(Mutex<Option<String>>);

impl Default for WatchState {
    fn default() -> Self {
        Self(Mutex::new(None))
    }
}

#[derive(Serialize, Clone)]
struct FileEvent {
    path: String,
    modified: u64,
}

#[derive(Serialize)]
struct GitDiff {
    diff: String,
    root: String,
}

#[tauri::command]
fn native_take_pending_file(state: State<'_, PendingFile>) -> Option<String> {
    state.0.lock().ok().and_then(|mut guard| guard.take())
}

#[tauri::command]
fn native_read_text(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path).map_err(|e| format!("読み込みに失敗しました: {e}"))
}

#[tauri::command]
fn native_write_text(path: String, contents: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    if let Some(parent) = target.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("フォルダを作成できません: {e}"))?;
        }
    }
    std::fs::write(&target, contents).map_err(|e| format!("保存に失敗しました: {e}"))
}

#[tauri::command]
fn native_read_base64(path: String) -> Result<String, String> {
    let bytes = std::fs::read(&path).map_err(|e| format!("読み込みに失敗しました: {e}"))?;
    Ok(BASE64.encode(bytes))
}

#[tauri::command]
fn native_write_base64(path: String, contents: String) -> Result<(), String> {
    let bytes = BASE64
        .decode(contents.as_bytes())
        .map_err(|e| format!("データを変換できません: {e}"))?;
    let target = PathBuf::from(&path);
    if let Some(parent) = target.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("フォルダを作成できません: {e}"))?;
        }
    }
    std::fs::write(&target, bytes).map_err(|e| format!("保存に失敗しました: {e}"))
}

#[tauri::command]
fn native_file_modified(path: String) -> Result<u64, String> {
    let metadata = std::fs::metadata(&path).map_err(|e| e.to_string())?;
    let modified = metadata
        .modified()
        .map_err(|e| e.to_string())?
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?;
    Ok(modified.as_millis() as u64)
}

#[tauri::command]
fn native_watch_file(
    path: String,
    app: AppHandle,
    state: State<'_, WatchState>,
) -> Result<(), String> {
    let target = PathBuf::from(&path);
    let parent = target
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .map(Path::to_path_buf)
        .unwrap_or_else(|| PathBuf::from("."));

    let mut guard = state
        .0
        .lock()
        .map_err(|_| "ファイル監視の状態を取得できません".to_string())?;
    // Drop the previous watcher (and close its channel) before installing a new one.
    *guard = None;

    let (tx, rx) = std::sync::mpsc::channel();
    let mut watcher = notify::recommended_watcher(move |result| {
        let _ = tx.send(result);
    })
    .map_err(|e| format!("ファイル監視を開始できません: {e}"))?;
    watcher
        .watch(&parent, RecursiveMode::NonRecursive)
        .map_err(|e| format!("ファイル監視を開始できません: {e}"))?;

    let target_for_thread = target.clone();
    let app_for_thread = app.clone();
    std::thread::spawn(move || loop {
        match rx.recv() {
            Ok(_) => {
                // Debounce editor "write + rename" bursts.
                std::thread::sleep(Duration::from_millis(220));
                while rx.try_recv().is_ok() {}
                let modified = std::fs::metadata(&target_for_thread)
                    .and_then(|m| m.modified())
                    .ok()
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_millis() as u64)
                    .unwrap_or(0);
                let payload = FileEvent {
                    path: target_for_thread.to_string_lossy().to_string(),
                    modified,
                };
                let _ = app_for_thread.emit("glx-file-changed", payload);
            }
            Err(_) => break,
        }
    });

    *guard = Some(watcher);
    Ok(())
}

#[tauri::command]
fn native_unwatch_file(state: State<'_, WatchState>) -> Result<(), String> {
    let mut guard = state
        .0
        .lock()
        .map_err(|_| "ファイル監視を停止できません".to_string())?;
    *guard = None;
    Ok(())
}

fn git_program() -> std::process::Command {
    #[cfg(target_os = "windows")]
    {
        for candidate in [
            r"C:\Program Files\Git\cmd\git.exe",
            r"C:\Program Files (x86)\Git\cmd\git.exe",
        ] {
            if Path::new(candidate).exists() {
                return std::process::Command::new(candidate);
            }
        }
    }
    std::process::Command::new("git")
}

fn git_output(dir: &Path, args: &[&str]) -> Result<std::process::Output, String> {
    git_program()
        .current_dir(dir)
        .args(args)
        .output()
        .map_err(|e| format!("git を実行できません（PATH を確認してください）: {e}"))
}

#[tauri::command]
fn native_git_diff(path: String) -> Result<GitDiff, String> {
    let target = PathBuf::from(&path);
    let dir = target
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .map(Path::to_path_buf)
        .unwrap_or_else(|| PathBuf::from("."));

    let root_output = git_output(&dir, &["rev-parse", "--show-toplevel"])?;
    if !root_output.status.success() {
        return Err("このファイルは Git リポジトリ内にありません".to_string());
    }
    let root = String::from_utf8_lossy(&root_output.stdout)
        .trim()
        .to_string();

    let target_str = target.to_string_lossy().to_string();
    let status_output = git_output(&dir, &["status", "--porcelain", "--", target_str.as_str()])?;
    let status = String::from_utf8_lossy(&status_output.stdout).to_string();
    let diff = if status.trim_start().starts_with("??") {
        let content = std::fs::read_to_string(&target).map_err(|e| e.to_string())?;
        content
            .lines()
            .map(|line| format!("+{line}"))
            .collect::<Vec<_>>()
            .join("\n")
    } else {
        let diff_output = git_output(&dir, &["diff", "--no-color", "--", target_str.as_str()])?;
        String::from_utf8_lossy(&diff_output.stdout).to_string()
    };

    Ok(GitDiff {
        diff: if diff.trim().is_empty() {
            "変更はありません。".to_string()
        } else {
            diff
        },
        root,
    })
}

#[tauri::command]
fn native_show_in_folder(path: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(format!("/select,\"{}\"", target.to_string_lossy()))
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg("-R")
            .arg(&target)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let parent = target.parent().unwrap_or(Path::new("."));
        std::process::Command::new("xdg-open")
            .arg(parent)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Open an http(s) URL in the user's default browser.
#[tauri::command]
fn native_open_external(url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("http:// または https:// のURLのみ開けます".to_string());
    }
    if url.chars().any(|c| c.is_control()) {
        return Err("URLに使用できない文字が含まれています".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        // Avoid `cmd /C start`, which would interpret `&` etc. in the URL.
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", url.as_str()])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&url)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(&url)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Whether `plugins.updater.pubkey` is configured in tauri.conf.json.
#[tauri::command]
fn native_updater_configured(app: AppHandle) -> bool {
    app.config()
        .plugins
        .0
        .get("updater")
        .and_then(|config| config.get("pubkey"))
        .and_then(|pubkey| pubkey.as_str())
        .map(|pubkey| !pubkey.trim().is_empty())
        .unwrap_or(false)
}

fn main() {
    let pending = std::env::args().skip(1).find(|arg| {
        let lower = arg.to_lowercase();
        lower.ends_with(".glx")
    });

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if let Some(path) = argv.iter().find(|arg| arg.to_lowercase().ends_with(".glx")) {
                let _ = app.emit("glx-open-file", path.clone());
            }
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(WatchState::default())
        .manage(PendingFile(Mutex::new(pending)))
        .on_window_event(|window, event| {
            if window.label() == "main"
                && matches!(
                    event,
                    tauri::WindowEvent::CloseRequested { .. } | tauri::WindowEvent::Destroyed
                )
            {
                if let Some(notes) = window.app_handle().get_webview_window("notes") {
                    let _ = notes.close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            native_take_pending_file,
            native_read_text,
            native_write_text,
            native_read_base64,
            native_write_base64,
            native_file_modified,
            native_watch_file,
            native_unwatch_file,
            native_git_diff,
            native_show_in_folder,
            native_open_external,
            native_updater_configured
        ])
        .run(tauri::generate_context!())
        .expect("error while running GalaxySlide");
}
