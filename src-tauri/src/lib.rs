use std::fs;
use std::path::Path;
use tauri::Manager;

const SAVE_FILE: &str = "levain-save.json";
const BACKUP_FILE: &str = "levain-save.bak.json";
const TMP_FILE: &str = "levain-save.json.tmp";

fn is_valid_json(raw: &str) -> bool {
    serde_json::from_str::<serde_json::Value>(raw).is_ok()
}

fn read_valid_json(path: &Path) -> Option<String> {
    let text = fs::read_to_string(path).ok()?;
    if is_valid_json(&text) {
        Some(text)
    } else {
        None
    }
}

/// Validates and atomically writes `payload` to `levain-save.json` in `dir`,
/// backing up any existing valid primary save to `levain-save.bak.json`.
pub fn write_save_in_dir(dir: &Path, payload: &str) -> Result<(), String> {
    serde_json::from_str::<serde_json::Value>(payload)
        .map_err(|e| format!("invalid save json: {e}"))?;

    fs::create_dir_all(dir).map_err(|e| format!("create save dir: {e}"))?;

    let save_path = dir.join(SAVE_FILE);
    let backup_path = dir.join(BACKUP_FILE);
    let tmp_path = dir.join(TMP_FILE);

    if read_valid_json(&save_path).is_some() {
        fs::copy(&save_path, &backup_path).map_err(|e| format!("copy backup save: {e}"))?;
    }

    fs::write(&tmp_path, payload).map_err(|e| format!("write temp save: {e}"))?;
    fs::rename(&tmp_path, &save_path).map_err(|e| format!("rename save: {e}"))?;

    Ok(())
}

/// Loads `levain-save.json` from `dir`, falling back to `levain-save.bak.json`
/// if the primary save is missing or fails JSON parsing.
pub fn load_save_in_dir(dir: &Path) -> Result<Option<String>, String> {
    if let Some(primary) = read_valid_json(&dir.join(SAVE_FILE)) {
        return Ok(Some(primary));
    }
    Ok(read_valid_json(&dir.join(BACKUP_FILE)))
}

#[tauri::command]
fn write_save(app: tauri::AppHandle, payload: String) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    write_save_in_dir(&dir, &payload)
}

#[tauri::command]
fn load_save(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    load_save_in_dir(&dir)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![load_save, write_save])
        .run(tauri::generate_context!())
        .expect("error while running levain");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicU64, Ordering};

    static TEST_COUNTER: AtomicU64 = AtomicU64::new(0);

    struct TempDir(PathBuf);

    impl TempDir {
        fn new(label: &str) -> Self {
            let n = TEST_COUNTER.fetch_add(1, Ordering::Relaxed);
            let path = std::env::temp_dir().join(format!(
                "levain-test-{label}-{}-{n}",
                std::process::id()
            ));
            let _ = fs::remove_dir_all(&path);
            Self(path)
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn missing_save_returns_none() {
        let dir = TempDir::new("missing");
        assert_eq!(load_save_in_dir(&dir.0).unwrap(), None);
    }

    #[test]
    fn atomic_write_and_reload_round_trips() {
        let dir = TempDir::new("roundtrip");
        let payload = r#"{"version":1,"flour":42}"#;

        write_save_in_dir(&dir.0, payload).unwrap();

        assert_eq!(load_save_in_dir(&dir.0).unwrap(), Some(payload.to_string()));
        assert!(!dir.0.join(TMP_FILE).exists());
        assert!(!dir.0.join(BACKUP_FILE).exists());
    }

    #[test]
    fn overwrite_creates_backup_of_previous_valid_save() {
        let dir = TempDir::new("backup");
        let first = r#"{"bake":1,"flour":10}"#;
        let second = r#"{"bake":2,"flour":99}"#;

        write_save_in_dir(&dir.0, first).unwrap();
        write_save_in_dir(&dir.0, second).unwrap();

        assert_eq!(load_save_in_dir(&dir.0).unwrap(), Some(second.to_string()));
        let bak = fs::read_to_string(dir.0.join(BACKUP_FILE)).unwrap();
        assert_eq!(bak, first);
    }

    #[test]
    fn invalid_json_is_rejected_without_touching_existing_save() {
        let dir = TempDir::new("reject-invalid");
        let valid = r#"{"bake":3,"flour":500}"#;

        write_save_in_dir(&dir.0, valid).unwrap();
        let err = write_save_in_dir(&dir.0, "{not valid json").unwrap_err();
        assert!(err.contains("invalid save json"));

        assert_eq!(load_save_in_dir(&dir.0).unwrap(), Some(valid.to_string()));
        assert!(!dir.0.join(BACKUP_FILE).exists());
        assert!(!dir.0.join(TMP_FILE).exists());
    }

    #[test]
    fn recovers_from_corrupt_primary_using_backup() {
        let dir = TempDir::new("recover-backup");
        let first = r#"{"bake":1,"mother":5}"#;
        let second = r#"{"bake":2,"mother":12}"#;

        write_save_in_dir(&dir.0, first).unwrap();
        write_save_in_dir(&dir.0, second).unwrap();

        // Simulate a truncated or corrupted primary save file.
        fs::write(dir.0.join(SAVE_FILE), r#"{"bake":2,"mo"#).unwrap();

        assert_eq!(load_save_in_dir(&dir.0).unwrap(), Some(first.to_string()));
    }
}
