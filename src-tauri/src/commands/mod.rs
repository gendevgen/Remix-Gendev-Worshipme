use tauri::{AppHandle, Manager};
use crate::presentation::{self, MonitorInfo};
use crate::security;

#[tauri::command]
pub async fn list_monitors(app: AppHandle) -> Result<Vec<MonitorInfo>, String> {
    presentation::enumerate_monitors(&app)
}

#[tauri::command]
pub async fn open_output_window(
    app: AppHandle,
    kind: String,
    monitor_id: String,
    fullscreen: Option<bool>,
    custom_left: Option<i32>,
    custom_top: Option<i32>,
    custom_width: Option<u32>,
    custom_height: Option<u32>,
) -> Result<(), String> {
    let custom_rect = match (custom_left, custom_top, custom_width, custom_height) {
        (Some(l), Some(t), Some(w), Some(h)) => Some((l, t, w, h)),
        _ => None,
    };
    presentation::open_clean_output_window(&app, &kind, &monitor_id, fullscreen, custom_rect)
}

#[tauri::command]
pub async fn close_output_window(app: AppHandle, kind: String) -> Result<(), String> {
    presentation::close_output_window(&app, &kind)
}

#[tauri::command]
pub async fn set_output_fullscreen(app: AppHandle, kind: String, fullscreen: bool) -> Result<bool, String> {
    presentation::set_output_fullscreen(&app, &kind, fullscreen)
}

#[tauri::command]
pub async fn is_output_fullscreen(app: AppHandle, kind: String) -> Result<bool, String> {
    presentation::is_output_fullscreen(&app, &kind)
}

#[tauri::command]
pub async fn is_output_window_open(app: AppHandle, kind: String) -> bool {
    presentation::is_output_window_open(&app, &kind)
}

#[tauri::command]
pub async fn sync_live_state(app: AppHandle, payload: serde_json::Value) {
    crate::remote::update_live_state(&payload);
    presentation::sync_output_state(&app, "projector", "worshipme:live-sync", &payload);
    presentation::sync_output_state(&app, "stage", "worshipme:live-sync", &payload);
}

#[tauri::command]
pub async fn sync_stage_state(app: AppHandle, payload: serde_json::Value) {
    crate::remote::update_stage_state(&payload);
    presentation::sync_output_state(&app, "stage", "worshipme:stage-sync", &payload);
}

#[tauri::command]
pub async fn sync_playlist_state(payload: serde_json::Value) {
    crate::remote::update_playlist_state(&payload);
}

#[tauri::command]
pub async fn get_lan_stage_server_info() -> Result<crate::remote::LanStageServerInfo, String> {
    Ok(crate::remote::get_server_info())
}

#[tauri::command]
pub async fn open_external_url(url: String) -> Result<bool, String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("http://") && !trimmed.starts_with("https://") {
        return Err("URL harus diawali http:// atau https://".to_string());
    }
    if trimmed.chars().any(|c| c.is_control() || matches!(c, '"' | '\'' | '`' | '<' | '>' | '|')) {
        return Err("URL mengandung karakter tidak valid.".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let mut rd = std::process::Command::new("rundll32");
        rd.args(["url.dll,FileProtocolHandler", trimmed]);
        rd.creation_flags(0x08000000);
        if rd.spawn().is_ok() {
            return Ok(true);
        }
        let mut cmd = std::process::Command::new("cmd");
        cmd.args(["/C", "start", "", trimmed]);
        cmd.creation_flags(0x08000000);
        cmd.spawn()
            .map_err(|e| format!("Gagal membuka browser PC: {}", e))?;
        return Ok(true);
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("Gagal membuka browser: {}", e))?;
        return Ok(true);
    }

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("Gagal membuka browser: {}", e))?;
        Ok(true)
    }
}

#[tauri::command]
pub async fn get_app_data_dir(app: AppHandle) -> Result<String, String> {
    app.path()
        .app_data_dir()
        .map(|p| p.to_string_lossy().to_string())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn store_secret(key_name: String, secret_value: String) -> Result<(), String> {
    security::save_keyring_secret(&key_name, &secret_value)
}

#[tauri::command]
pub async fn read_secret(key_name: String) -> Result<Option<String>, String> {
    security::get_keyring_secret(&key_name)
}

/// Fetches text/JSON/HTML from an external HTTPS URL natively from Rust
/// so the Windows .exe completely bypasses WebView2 CORS restrictions
/// for YouTube search, Alkitab API, and LRCLIB lyrics.
#[tauri::command]
pub async fn http_get_text(url: String) -> Result<String, String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("Invalid URL scheme".to_string());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let mut cmd = std::process::Command::new("curl");
        cmd.args([
            "-sL",
            "--max-time",
            "9",
            "-A",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            "-H",
            "Accept-Language: id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
            &url,
        ]);
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
        }
        if let Ok(output) = cmd.output() {
            if output.status.success() && !output.stdout.is_empty() {
                return Ok(String::from_utf8_lossy(&output.stdout).into_owned());
            }
        }

        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            let ps_script = format!(
                "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; (Invoke-WebRequest -UseBasicParsing -TimeoutSec 9 -Uri '{}' -UserAgent 'Mozilla/5.0').Content",
                url.replace('\'', "''")
            );
            let mut ps = std::process::Command::new("powershell");
            ps.args(["-NoProfile", "-NonInteractive", "-Command", &ps_script]);
            ps.creation_flags(0x08000000); // CREATE_NO_WINDOW
            if let Ok(out) = ps.output() {
                if out.status.success() && !out.stdout.is_empty() {
                    return Ok(String::from_utf8_lossy(&out.stdout).into_owned());
                }
            }
        }

        Err("Gagal mengambil data internet dari URL tujuan.".to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct StoragePathsInfo {
    pub root_dir: String,
    pub media_library_location: String,
    pub import_folder: String,
    pub cache_location: String,
    pub ai_output_location: String,
    pub backup_location: String,
    pub is_windows_public_docs: bool,
}

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct StorageFolderStat {
    pub key: String,
    pub label: String,
    pub path: String,
    pub exists: bool,
    pub file_count: u64,
    pub total_bytes: u64,
}

#[derive(serde::Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct StorageMediaScanEntry {
    pub path: String,
    pub file_name: String,
    pub media_type: String,
    pub mime_type: String,
    pub file_size: u64,
    pub modified_ms: u64,
}

#[derive(serde::Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct StorageFileReadResult {
    pub data_base64: String,
    pub mime_type: String,
    pub file_name: String,
    pub file_size: u64,
}

#[derive(serde::Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ClearCacheResult {
    pub deleted_files: u64,
    pub freed_bytes: u64,
}

pub fn resolve_public_documents_root() -> (std::path::PathBuf, bool) {
    #[cfg(target_os = "windows")]
    {
        let public_base = std::env::var("PUBLIC")
            .ok()
            .filter(|v| !v.trim().is_empty())
            .unwrap_or_else(|| "C:\\Users\\Public".to_string());
        let root = std::path::PathBuf::from(public_base)
            .join("Documents")
            .join("GENDEV WORSHIPME");
        return (root, true);
    }

    #[cfg(not(target_os = "windows"))]
    {
        let home_base = std::env::var("HOME")
            .ok()
            .filter(|v| !v.trim().is_empty())
            .unwrap_or_else(|| ".".to_string());
        let root = std::path::PathBuf::from(home_base)
            .join("Documents")
            .join("GENDEV WORSHIPME");
        (root, false)
    }
}

pub fn build_default_storage_paths() -> StoragePathsInfo {
    let (root, is_win_pub) = resolve_public_documents_root();
    StoragePathsInfo {
        root_dir: root.to_string_lossy().to_string(),
        media_library_location: root.join("Media").to_string_lossy().to_string(),
        import_folder: root.join("Imports").to_string_lossy().to_string(),
        cache_location: root.join("Cache").to_string_lossy().to_string(),
        ai_output_location: root.join("AI-Outputs").to_string_lossy().to_string(),
        backup_location: root.join("Backups").to_string_lossy().to_string(),
        is_windows_public_docs: is_win_pub,
    }
}

pub fn ensure_all_storage_dirs_sync(paths: &StoragePathsInfo) -> Result<(), String> {
    let dirs = [
        &paths.root_dir,
        &paths.media_library_location,
        &paths.import_folder,
        &paths.cache_location,
        &paths.ai_output_location,
        &paths.backup_location,
    ];
    for dir in dirs {
        if dir.trim().is_empty() {
            continue;
        }
        std::fs::create_dir_all(dir)
            .map_err(|e| format!("Gagal membuat folder '{}': {}", dir, e))?;
    }

    if !paths.root_dir.trim().is_empty() {
        let root_path = std::path::PathBuf::from(&paths.root_dir);
        let key_file = root_path.join("gemini-personal.key");
        if !key_file.exists() {
            let _ = std::fs::write(
                &key_file,
                "# Opsional: Tempel API Key Google AI Studio (Gemini Gratis) pribadi Anda di baris baru di bawah ini.\n\
                 # Dapatkan gratis di: https://aistudio.google.com/apikey\n\
                 # Simpan file ini lalu klik \"Cek Ulang Status AI\" di Chatbot AI -> Pengaturan & Model.\n\
                 # Tanpa file ini pun aplikasi tetap online gratis via Pollinations AI / Ollama Lokal.\n",
            );
        }
        let guide_file = root_path.join("CARA-PAKAI-GEMINI-GRATIS.txt");
        if !guide_file.exists() {
            let _ = std::fs::write(
                &guide_file,
                "PANDUAN AI GRATIS — GENDEV WORSHIPME\r\n\
                 =====================================\r\n\
                 1. MODE OTOMATIS GRATIS (LANGSUNG PAKAI):\r\n\
                    Aplikasi otomatis memakai Ollama Lokal (jika terpasang di PC), Pollinations AI Publik (Gratis),\r\n\
                    LRCLIB Lirik Online, dan Alkitab TB 66 Kitab Offline.\r\n\r\n\
                 2. OPSIONAL — GEMINI GRATIS PRIBADI ANDA SENDIRI:\r\n\
                    - Buat key gratis di https://aistudio.google.com/apikey dengan akun Google Anda sendiri.\r\n\
                    - Buka file \"gemini-personal.key\" di folder ini menggunakan Notepad.\r\n\
                    - Tempel kunci tersebut di baris paling bawah (tanpa tanda #), lalu Save.\r\n\
                    - Klik \"Cek Ulang Status AI\" di menu Chatbot AI -> Pengaturan & Model.\r\n",
            );
        }
    }
    Ok(())
}

fn dir_stats_recursive(path: &std::path::Path, depth: u8) -> (u64, u64) {
    if depth > 4 {
        return (0, 0);
    }
    let Ok(entries) = std::fs::read_dir(path) else {
        return (0, 0);
    };
    let mut files = 0u64;
    let mut bytes = 0u64;
    for entry in entries.flatten() {
        let p = entry.path();
        if let Ok(meta) = entry.metadata() {
            if meta.is_file() {
                files += 1;
                bytes += meta.len();
            } else if meta.is_dir() {
                let (sub_f, sub_b) = dir_stats_recursive(&p, depth + 1);
                files += sub_f;
                bytes += sub_b;
            }
        }
    }
    (files, bytes)
}

fn infer_media_type_and_mime(path: &std::path::Path) -> Option<(&'static str, &'static str)> {
    let ext = path.extension()?.to_str()?.to_ascii_lowercase();
    match ext.as_str() {
        "jpg" | "jpeg" => Some(("image", "image/jpeg")),
        "png" => Some(("image", "image/png")),
        "webp" => Some(("image", "image/webp")),
        "gif" => Some(("image", "image/gif")),
        "bmp" => Some(("image", "image/bmp")),
        "mp4" | "m4v" => Some(("video", "video/mp4")),
        "webm" => Some(("video", "video/webm")),
        "mov" => Some(("video", "video/quicktime")),
        "mkv" => Some(("video", "video/x-matroska")),
        "avi" => Some(("video", "video/x-msvideo")),
        "mp3" => Some(("audio", "audio/mpeg")),
        "wav" => Some(("audio", "audio/wav")),
        "flac" => Some(("audio", "audio/flac")),
        "aac" | "m4a" => Some(("audio", "audio/mp4")),
        "ogg" => Some(("audio", "audio/ogg")),
        _ => None,
    }
}

fn decode_base64_clean(input: &str) -> Result<Vec<u8>, String> {
    let payload = match input.find(",") {
        Some(idx) if input[..idx].contains("base64") => &input[idx + 1..],
        _ => input,
    };
    let mut out = Vec::with_capacity((payload.len() * 3) / 4);
    let mut buf: u32 = 0;
    let mut bits: u8 = 0;
    for b in payload.bytes() {
        let val = match b {
            b'A'..=b'Z' => b - b'A',
            b'a'..=b'z' => b - b'a' + 26,
            b'0'..=b'9' => b - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            b'=' | b'\n' | b'\r' | b' ' | b'\t' => continue,
            _ => return Err("Format base64 tidak valid.".to_string()),
        };
        buf = (buf << 6) | (val as u32);
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push(((buf >> bits) & 0xFF) as u8);
        }
    }
    Ok(out)
}

fn encode_base64_bytes(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(((bytes.len() + 2) / 3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push(if chunk.len() > 1 {
            TABLE[((n >> 6) & 63) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[(n & 63) as usize] as char
        } else {
            '='
        });
    }
    out
}

#[tauri::command]
pub async fn get_default_storage_paths() -> Result<StoragePathsInfo, String> {
    let defaults = build_default_storage_paths();
    let _ = ensure_all_storage_dirs_sync(&defaults);
    Ok(defaults)
}

#[tauri::command]
pub async fn ensure_storage_dirs(paths: StoragePathsInfo) -> Result<bool, String> {
    ensure_all_storage_dirs_sync(&paths)?;
    Ok(true)
}

#[tauri::command]
pub async fn inspect_storage_dirs(paths: StoragePathsInfo) -> Result<Vec<StorageFolderStat>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let entries = [
            ("mediaLibraryLocation", "Media Library (Video, Gambar & Audio)", &paths.media_library_location),
            ("importFolder", "Folder Impor Lagu & Alkitab", &paths.import_folder),
            ("aiOutputLocation", "Hasil AI Studio & Latar", &paths.ai_output_location),
            ("backupLocation", "Backup & Jadwal Ibadah", &paths.backup_location),
            ("cacheLocation", "Cache Sementara & Thumbnail", &paths.cache_location),
        ];
        entries
            .into_iter()
            .map(|(key, label, path_str)| {
                let p = std::path::Path::new(path_str);
                let exists = p.exists() && p.is_dir();
                let (file_count, total_bytes) = if exists {
                    dir_stats_recursive(p, 0)
                } else {
                    (0, 0)
                };
                StorageFolderStat {
                    key: key.to_string(),
                    label: label.to_string(),
                    path: path_str.clone(),
                    exists,
                    file_count,
                    total_bytes,
                }
            })
            .collect::<Vec<_>>()
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn pick_storage_folder(
    initial_path: Option<String>,
    title: Option<String>,
) -> Result<Option<String>, String> {
    #[cfg(target_os = "windows")]
    {
        return tauri::async_runtime::spawn_blocking(move || {
            use std::os::windows::process::CommandExt;
            let safe_title = title
                .unwrap_or_else(|| "Pilih Folder Penyimpanan GENDEV WORSHIPME".to_string())
                .replace('\'', "''");
            let safe_initial = initial_path
                .unwrap_or_else(|| build_default_storage_paths().root_dir)
                .replace('\'', "''");
            let script = format!(
                "Add-Type -AssemblyName System.Windows.Forms; \
                 $d = New-Object System.Windows.Forms.FolderBrowserDialog; \
                 $d.Description = '{}'; \
                 $d.ShowNewFolderButton = $true; \
                 if (Test-Path '{}') {{ $d.SelectedPath = '{}' }}; \
                 $r = $d.ShowDialog(); \
                 if ($r -eq [System.Windows.Forms.DialogResult]::OK) {{ [Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Write-Output $d.SelectedPath }}",
                safe_title, safe_initial, safe_initial
            );
            let mut cmd = std::process::Command::new("powershell");
            cmd.args(["-NoProfile", "-STA", "-Command", &script]);
            cmd.creation_flags(0x08000000);
            let output = cmd
                .output()
                .map_err(|e| format!("Gagal membuka dialog folder Windows: {}", e))?;
            if !output.status.success() {
                return Ok(None);
            }
            let picked = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if picked.is_empty() {
                Ok(None)
            } else {
                Ok(Some(picked))
            }
        })
        .await
        .map_err(|e| e.to_string())?;
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = (initial_path, title);
        Ok(None)
    }
}

#[tauri::command]
pub async fn open_storage_folder(folder_path: String) -> Result<bool, String> {
    if folder_path.trim().is_empty() {
        return Err("Lokasi folder kosong.".to_string());
    }
    let p = std::path::PathBuf::from(&folder_path);
    std::fs::create_dir_all(&p)
        .map_err(|e| format!("Gagal menyiapkan folder '{}': {}", folder_path, e))?;

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&p)
            .spawn()
            .map_err(|e| format!("Gagal membuka Windows Explorer: {}", e))?;
        return Ok(true);
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&p)
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(true);
    }

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(&p)
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(true)
    }
}

#[tauri::command]
pub async fn save_file_to_storage(
    folder_path: String,
    file_name: String,
    base64_data: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = std::path::PathBuf::from(&folder_path);
        std::fs::create_dir_all(&dir)
            .map_err(|e| format!("Gagal membuat folder tujuan: {}", e))?;
        let clean_name: String = std::path::Path::new(&file_name)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("media-file.bin")
            .chars()
            .map(|c| {
                if c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-' | ' ') {
                    c
                } else {
                    '_'
                }
            })
            .collect();
        let target = dir.join(if clean_name.trim().is_empty() {
            "media-file.bin".to_string()
        } else {
            clean_name
        });
        let bytes = decode_base64_clean(&base64_data)?;
        std::fs::write(&target, bytes)
            .map_err(|e| format!("Gagal menulis file media ke disk: {}", e))?;
        Ok(target.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn scan_storage_media_files(folder_path: String) -> Result<Vec<StorageMediaScanEntry>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = std::path::PathBuf::from(&folder_path);
        if !root.exists() {
            std::fs::create_dir_all(&root).map_err(|e| e.to_string())?;
            return Ok(Vec::new());
        }
        let mut results = Vec::new();
        fn walk(dir: &std::path::Path, depth: u8, out: &mut Vec<StorageMediaScanEntry>) {
            if depth > 3 {
                return;
            }
            let Ok(entries) = std::fs::read_dir(dir) else {
                return;
            };
            for entry in entries.flatten() {
                let p = entry.path();
                let Ok(meta) = entry.metadata() else {
                    continue;
                };
                if meta.is_dir() {
                    walk(&p, depth + 1, out);
                } else if meta.is_file() {
                    if let Some((media_type, mime_type)) = infer_media_type_and_mime(&p) {
                        let modified_ms = meta
                            .modified()
                            .ok()
                            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                            .map(|d| d.as_millis() as u64)
                            .unwrap_or(0);
                        let file_name = p
                            .file_name()
                            .and_then(|n| n.to_str())
                            .unwrap_or("file")
                            .to_string();
                        out.push(StorageMediaScanEntry {
                            path: p.to_string_lossy().to_string(),
                            file_name,
                            media_type: media_type.to_string(),
                            mime_type: mime_type.to_string(),
                            file_size: meta.len(),
                            modified_ms,
                        });
                    }
                }
            }
        }
        walk(&root, 0, &mut results);
        Ok(results)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn read_storage_file_base64(file_path: String) -> Result<StorageFileReadResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let p = std::path::PathBuf::from(&file_path);
        let meta = std::fs::metadata(&p)
            .map_err(|e| format!("File tidak ditemukan '{}': {}", file_path, e))?;
        if meta.len() > 150 * 1024 * 1024 {
            return Err("Ukuran file melebihi batas aman 150MB untuk sinkronisasi memori.".to_string());
        }
        let bytes = std::fs::read(&p).map_err(|e| format!("Gagal membaca file: {}", e))?;
        let (_, mime_type) = infer_media_type_and_mime(&p).unwrap_or(("image", "application/octet-stream"));
        let file_name = p
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("file")
            .to_string();
        Ok(StorageFileReadResult {
            data_base64: encode_base64_bytes(&bytes),
            mime_type: mime_type.to_string(),
            file_name,
            file_size: bytes.len() as u64,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn clear_storage_cache(cache_dir: String) -> Result<ClearCacheResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let p = std::path::PathBuf::from(&cache_dir);
        if !p.exists() {
            std::fs::create_dir_all(&p).map_err(|e| e.to_string())?;
            return Ok(ClearCacheResult {
                deleted_files: 0,
                freed_bytes: 0,
            });
        }
        let (deleted_files, freed_bytes) = dir_stats_recursive(&p, 0);
        if let Ok(entries) = std::fs::read_dir(&p) {
            for entry in entries.flatten() {
                let ep = entry.path();
                if ep.is_dir() {
                    let _ = std::fs::remove_dir_all(ep);
                } else {
                    let _ = std::fs::remove_file(ep);
                }
            }
        }
        Ok(ClearCacheResult {
            deleted_files,
            freed_bytes,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(serde::Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PersonalGeminiStatus {
    pub configured: bool,
    pub source: Option<String>,
    pub key_file_path: String,
    pub root_dir: String,
}

#[derive(serde::Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PersonalGeminiChatResult {
    pub ok: bool,
    pub text: String,
    pub model: String,
    pub source: String,
    pub error: Option<String>,
}

fn parse_personal_key_text(raw: &str) -> Option<String> {
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty()
            || trimmed.starts_with('#')
            || trimmed.starts_with("//")
            || trimmed.starts_with(';')
        {
            continue;
        }
        let stripped = trimmed
            .strip_prefix("GEMINI_API_KEY=")
            .or_else(|| trimmed.strip_prefix("gemini_api_key="))
            .unwrap_or(trimmed)
            .trim()
            .trim_matches('"')
            .trim_matches('\'')
            .trim();
        if stripped.len() >= 18
            && stripped != "MY_GEMINI_API_KEY"
            && !stripped.contains(char::is_whitespace)
        {
            return Some(stripped.to_string());
        }
    }
    None
}

fn resolve_personal_gemini_key_and_source() -> Option<(String, String)> {
    if let Ok(Some(secret)) = security::get_keyring_secret("gemini_personal_api_key") {
        if let Some(parsed) = parse_personal_key_text(&secret) {
            return Some((parsed, "os_keyring".to_string()));
        }
    }
    let (root_dir, _) = resolve_public_documents_root();
    let key_file = root_dir.join("gemini-personal.key");
    if let Ok(contents) = std::fs::read_to_string(&key_file) {
        if let Some(parsed) = parse_personal_key_text(&contents) {
            return Some((parsed, "public_documents_file".to_string()));
        }
    }
    None
}

fn build_unique_temp_file(prefix: &str, ext: &str) -> std::path::PathBuf {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    std::env::temp_dir().join(format!("{}_{}_{}.{}", prefix, std::process::id(), nanos, ext))
}

fn sanitize_header_piece(input: &str) -> Option<String> {
    if input.contains('\r') || input.contains('\n') || input.contains('\0') {
        return None;
    }
    let trimmed = input.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    }
}

fn run_http_post_json_sync(
    url: &str,
    body_json: &str,
    headers: &[(String, String)],
) -> Result<String, String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("Invalid URL scheme".to_string());
    }

    let body_path = build_unique_temp_file("gw_post_body", "json");
    std::fs::write(&body_path, body_json.as_bytes())
        .map_err(|e| format!("Gagal menyiapkan payload HTTPS: {}", e))?;

    let cfg_path = build_unique_temp_file("gw_post_cfg", "txt");
    let mut cfg_lines = vec![
        "header = \"Content-Type: application/json\"".to_string(),
        "header = \"Accept: application/json\"".to_string(),
    ];
    for (k, v) in headers {
        if let (Some(sk), Some(sv)) = (sanitize_header_piece(k), sanitize_header_piece(v)) {
            let escaped = format!("{}: {}", sk, sv)
                .replace('\\', "\\\\")
                .replace('"', "\\\"");
            cfg_lines.push(format!("header = \"{}\"", escaped));
        }
    }
    let cfg_ok = std::fs::write(&cfg_path, cfg_lines.join("\n")).is_ok();

    let mut curl_result: Option<String> = None;
    if cfg_ok {
        let mut cmd = std::process::Command::new("curl");
        let data_arg = format!("@{}", body_path.to_string_lossy());
        cmd.args([
            "-sL",
            "--max-time",
            "22",
            "-X",
            "POST",
            "-K",
            &cfg_path.to_string_lossy(),
            "--data-binary",
            &data_arg,
            url,
        ]);
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
        }
        if let Ok(output) = cmd.output() {
            if output.status.success() && !output.stdout.is_empty() {
                curl_result = Some(String::from_utf8_lossy(&output.stdout).into_owned());
            }
        }
    }
    let _ = std::fs::remove_file(&cfg_path);

    if let Some(res) = curl_result {
        let _ = std::fs::remove_file(&body_path);
        return Ok(res);
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let mut header_entries = Vec::new();
        for (k, v) in headers {
            if let (Some(sk), Some(sv)) = (sanitize_header_piece(k), sanitize_header_piece(v)) {
                header_entries.push(format!(
                    "'{}' = '{}'",
                    sk.replace('\'', "''"),
                    sv.replace('\'', "''")
                ));
            }
        }
        let headers_ps = format!("@{{{}}}", header_entries.join("; "));
        let ps_script = format!(
            "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; \
             $body = [System.IO.File]::ReadAllText('{}', [System.Text.Encoding]::UTF8); \
             $hdr = {}; \
             $resp = Invoke-WebRequest -UseBasicParsing -Method Post -TimeoutSec 22 -Uri '{}' -ContentType 'application/json; charset=utf-8' -Headers $hdr -Body ([System.Text.Encoding]::UTF8.GetBytes($body)); \
             Write-Output $resp.Content",
            body_path.to_string_lossy().replace('\'', "''"),
            headers_ps,
            url.replace('\'', "''")
        );
        let mut ps = std::process::Command::new("powershell");
        ps.args(["-NoProfile", "-NonInteractive", "-Command", &ps_script]);
        ps.creation_flags(0x08000000); // CREATE_NO_WINDOW
        let ps_out = ps.output();
        let _ = std::fs::remove_file(&body_path);
        if let Ok(out) = ps_out {
            if out.status.success() && !out.stdout.is_empty() {
                return Ok(String::from_utf8_lossy(&out.stdout).into_owned());
            }
        }
        return Err("Gagal mengirim permintaan HTTPS ke layanan AI.".to_string());
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = std::fs::remove_file(&body_path);
        Err("Gagal mengirim permintaan HTTPS ke layanan AI.".to_string())
    }
}

#[tauri::command]
pub async fn http_post_json(
    url: String,
    body_json: String,
    headers_json: Option<String>,
) -> Result<String, String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("Invalid URL scheme".to_string());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let mut headers = Vec::new();
        if let Some(raw_h) = headers_json {
            if let Ok(map) = serde_json::from_str::<std::collections::HashMap<String, String>>(&raw_h)
            {
                for (k, v) in map {
                    headers.push((k, v));
                }
            }
        }
        run_http_post_json_sync(&url, &body_json, &headers)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn get_personal_gemini_status() -> Result<PersonalGeminiStatus, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let defaults = build_default_storage_paths();
        let _ = ensure_all_storage_dirs_sync(&defaults);
        let (root_dir, _) = resolve_public_documents_root();
        let key_file_path = root_dir.join("gemini-personal.key").to_string_lossy().to_string();
        let found = resolve_personal_gemini_key_and_source();
        PersonalGeminiStatus {
            configured: found.is_some(),
            source: found.map(|(_, s)| s),
            key_file_path,
            root_dir: defaults.root_dir,
        }
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn call_personal_gemini_chat(
    model: String,
    contents_json: String,
    system_instruction: Option<String>,
) -> Result<PersonalGeminiChatResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some((api_key, source)) = resolve_personal_gemini_key_and_source() else {
            return Ok(PersonalGeminiChatResult {
                ok: false,
                text: String::new(),
                model,
                source: "none".to_string(),
                error: Some("Kunci Gemini pribadi belum dikonfigurasi di PC.".to_string()),
            });
        };

        let sanitized_model: String = model
            .trim()
            .trim_start_matches("models/")
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
            .collect();
        let clean_model = if sanitized_model.len() >= 3 {
            sanitized_model
        } else {
            "gemini-2.5-flash".to_string()
        };

        let contents_val: serde_json::Value = serde_json::from_str(&contents_json)
            .unwrap_or_else(|_| {
                serde_json::json!([{
                    "role": "user",
                    "parts": [{ "text": contents_json }]
                }])
            });

        let mut payload = serde_json::json!({
            "contents": contents_val,
        });
        if let Some(sys) = system_instruction {
            if !sys.trim().is_empty() {
                payload["systemInstruction"] = serde_json::json!({
                    "parts": [{ "text": sys.trim() }]
                });
            }
        }

        let endpoint = format!(
            "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent",
            clean_model
        );
        let body_str = payload.to_string();
        let headers = vec![("x-goog-api-key".to_string(), api_key)];

        let raw_resp = match run_http_post_json_sync(&endpoint, &body_str, &headers) {
            Ok(r) => r,
            Err(err) => {
                return Ok(PersonalGeminiChatResult {
                    ok: false,
                    text: String::new(),
                    model: clean_model,
                    source,
                    error: Some(err),
                });
            }
        };

        let parsed: serde_json::Value = match serde_json::from_str(&raw_resp) {
            Ok(v) => v,
            Err(_) => {
                return Ok(PersonalGeminiChatResult {
                    ok: false,
                    text: String::new(),
                    model: clean_model,
                    source,
                    error: Some("Respons Gemini API bukan JSON yang valid.".to_string()),
                });
            }
        };

        if let Some(err_obj) = parsed.get("error") {
            let err_msg = err_obj
                .get("message")
                .and_then(|m| m.as_str())
                .unwrap_or("Permintaan ke Gemini pribadi ditolak atau kuota habis.")
                .to_string();
            return Ok(PersonalGeminiChatResult {
                ok: false,
                text: String::new(),
                model: clean_model,
                source,
                error: Some(err_msg),
            });
        }

        let mut parts_text = Vec::new();
        if let Some(parts) = parsed
            .get("candidates")
            .and_then(|c| c.get(0))
            .and_then(|c0| c0.get("content"))
            .and_then(|cnt| cnt.get("parts"))
            .and_then(|p| p.as_array())
        {
            for part in parts {
                if let Some(t) = part.get("text").and_then(|x| x.as_str()) {
                    if !t.trim().is_empty() {
                        parts_text.push(t.trim().to_string());
                    }
                }
            }
        }

        let final_text = parts_text.join("\n").trim().to_string();
        if final_text.is_empty() {
            return Ok(PersonalGeminiChatResult {
                ok: false,
                text: String::new(),
                model: clean_model,
                source,
                error: Some("Gemini pribadi mengembalikan respons kosong.".to_string()),
            });
        }

        Ok(PersonalGeminiChatResult {
            ok: true,
            text: final_text,
            model: clean_model,
            source,
            error: None,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}


