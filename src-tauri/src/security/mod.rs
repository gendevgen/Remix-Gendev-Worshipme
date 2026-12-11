use keyring::Entry;
use std::path::{Path, PathBuf};

const SERVICE_NAME: &str = "com.gendev.worshipme";

pub fn save_keyring_secret(key_name: &str, value: &str) -> Result<(), String> {
    let entry = Entry::new(SERVICE_NAME, key_name).map_err(|e| e.to_string())?;
    entry.set_password(value).map_err(|e| e.to_string())
}

pub fn get_keyring_secret(key_name: &str) -> Result<Option<String>, String> {
    let entry = Entry::new(SERVICE_NAME, key_name).map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(val) => Ok(Some(val)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

pub fn confine_path(base_dir: &Path, relative_file: &str) -> Result<PathBuf, String> {
    let file_name = Path::new(relative_file)
        .file_name()
        .ok_or_else(|| "Invalid filename".to_string())?;
    let resolved = base_dir.join(file_name);
    if !resolved.starts_with(base_dir) {
        return Err("Path traversal denied".to_string());
    }
    Ok(resolved)
}
