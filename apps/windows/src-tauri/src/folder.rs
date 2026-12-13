//! The sync folder: one folder the reader chose, remembered across restarts, reached only through
//! the commands below.
//!
//! The web side never sees the path as something it can read from. It can ask for a file by bare
//! name (`folder_read`, `folder_write`) and nothing else, so even a compromised page could only
//! touch Glimmark's own `*.glimmark.json` files, and the `pdf.<fingerprint>.glimmark.pdf` copies of
//! PDFs (`folder_read_bytes`, `folder_write_bytes`), in that one folder.

use crate::error::CmdError;
use crate::fsio;
use crate::export::{body_bytes, NAME_HEADER};
use crate::names::{
    is_sync_candidate, validate_file_name, validate_pdf_copy_name, validate_write_name,
};
use percent_encoding::percent_decode_str;
use crate::watch::{self, RecentWrites};
use notify::RecommendedWatcher;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Instant;
use tauri::async_runtime::spawn_blocking;
use tauri::ipc::{Request, Response};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

const SETTINGS_FILE: &str = "settings.json";

/// Largest file the web side may write.
const MAX_WRITE_BYTES: usize = 16 * 1024 * 1024;

/// Largest PDF copy read or written. Matches `MAX_PDF_COPY_BYTES` in `packages/core`.
const MAX_PDF_BYTES: usize = 200 * 1024 * 1024;

#[derive(Default)]
pub struct SyncFolder {
    root: Mutex<Option<PathBuf>>,
    watcher: Mutex<Option<RecommendedWatcher>>,
    recent: Arc<Mutex<RecentWrites>>,
}

impl SyncFolder {
    fn root(&self) -> Result<PathBuf, CmdError> {
        self.root.lock().ok().and_then(|r| r.clone()).ok_or_else(CmdError::no_folder)
    }
}

#[derive(Serialize, Deserialize, Default, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
struct Settings {
    sync_folder: Option<String>,
}

#[derive(Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FolderInfo {
    pub path: String,
    /// What to show: the last part of the path, or the drive for a drive root.
    pub name: String,
    /// False when the folder is gone (a drive that is not mounted, a deleted folder).
    pub available: bool,
}

fn display_name(path: &Path) -> String {
    match path.file_name().and_then(|n| n.to_str()) {
        Some(name) => name.to_owned(),
        // A drive root (`G:\\`) or `/`: show the path without the trailing separator, if that
        // leaves anything.
        None => {
            let whole = path.to_string_lossy();
            match whole.trim_end_matches(['\\', '/']) {
                "" => whole.into_owned(),
                trimmed => trimmed.to_owned(),
            }
        }
    }
}

fn info(path: &Path) -> FolderInfo {
    FolderInfo {
        path: path.to_string_lossy().into_owned(),
        name: display_name(path),
        available: path.is_dir(),
    }
}

// --- Settings -------------------------------------------------------------------------------

fn read_settings(file: &Path) -> Settings {
    std::fs::read_to_string(file)
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

fn write_settings(file: &Path, settings: &Settings) -> std::io::Result<()> {
    let (Some(dir), Some(name)) = (file.parent(), file.file_name().and_then(|n| n.to_str())) else {
        return Err(std::io::Error::other("invalid settings path"));
    };
    std::fs::create_dir_all(dir)?;
    let json = serde_json::to_vec_pretty(settings).map_err(std::io::Error::other)?;
    fsio::write_atomic(dir, name, &json)
}

fn settings_file(app: &AppHandle) -> Result<PathBuf, CmdError> {
    Ok(app.path().app_config_dir()?.join(SETTINGS_FILE))
}

// --- Finding Google Drive -------------------------------------------------------------------

/// Where Google Drive for desktop may keep "My Drive" on Windows: the `G:` drive (or another
/// letter) when it streams files, or the `Google Drive` folder in the user profile when it
/// mirrors them.
#[cfg(windows)]
pub fn drive_candidates(home: Option<&Path>, _list_dir: &dyn Fn(&Path) -> Vec<PathBuf>) -> Vec<PathBuf> {
    let letters = std::iter::once('G').chain(('D'..='Z').filter(|c| *c != 'G'));
    let mut candidates: Vec<PathBuf> =
        letters.map(|c| PathBuf::from(format!("{c}:\\My Drive"))).collect();
    if let Some(home) = home {
        candidates.push(home.join("Google Drive").join("My Drive"));
        candidates.push(home.join("Google Drive"));
        candidates.push(home.join("My Drive"));
    }
    candidates
}

/// Where Google Drive for desktop may keep "My Drive" on a Mac: one
/// `~/Library/CloudStorage/GoogleDrive-<account>` folder per signed-in account (a File Provider,
/// macOS 12.3 and later), the `/Volumes/GoogleDrive` disk older versions mounted, or a mirrored
/// `~/Google Drive`. "My Drive" has another name in some languages, so the account folder itself
/// is a candidate too.
#[cfg(not(windows))]
pub fn drive_candidates(home: Option<&Path>, list_dir: &dyn Fn(&Path) -> Vec<PathBuf>) -> Vec<PathBuf> {
    let mut candidates = Vec::new();
    if let Some(home) = home {
        let mut accounts: Vec<PathBuf> = list_dir(&home.join("Library").join("CloudStorage"))
            .into_iter()
            .filter(|p| {
                p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("GoogleDrive"))
            })
            .collect();
        accounts.sort();
        candidates.extend(accounts.iter().map(|a| a.join("My Drive")));
        candidates.extend(accounts);
    }
    candidates.push(PathBuf::from("/Volumes/GoogleDrive/My Drive"));
    if let Some(home) = home {
        candidates.push(home.join("Google Drive").join("My Drive"));
        candidates.push(home.join("Google Drive"));
    }
    candidates
}

/// The first of `candidates` that exists. When a `Glimmark` folder already exists in it, that one
/// wins.
pub fn detect_drive_folder(
    candidates: Vec<PathBuf>,
    exists: &dyn Fn(&Path) -> bool,
) -> Option<PathBuf> {
    let root = candidates.into_iter().find(|p| exists(p))?;
    let ours = root.join("Glimmark");
    Some(if exists(&ours) { ours } else { root })
}

fn home_dir() -> Option<PathBuf> {
    let var = if cfg!(windows) { "USERPROFILE" } else { "HOME" };
    std::env::var_os(var).filter(|v| !v.is_empty()).map(PathBuf::from)
}

fn list_dir(dir: &Path) -> Vec<PathBuf> {
    std::fs::read_dir(dir)
        .map(|entries| entries.filter_map(|e| e.ok().map(|e| e.path())).collect())
        .unwrap_or_default()
}

fn default_dialog_folder(current: Option<PathBuf>) -> Option<PathBuf> {
    if let Some(parent) = current.as_deref().and_then(Path::parent) {
        if parent.is_dir() {
            return Some(parent.to_owned());
        }
    }
    let home = home_dir();
    detect_drive_folder(drive_candidates(home.as_deref(), &list_dir), &|p| p.is_dir())
}

// --- Choosing and remembering the folder ----------------------------------------------------

/// Fail early, with a clear error, when the chosen folder cannot be written to.
fn check_writable(dir: &Path) -> std::io::Result<()> {
    let probe = format!(".glimmark-probe-{}.tmp", std::process::id());
    let path = dir.join(&probe);
    std::fs::write(&path, b"")?;
    std::fs::remove_file(path)
}

fn apply_root(app: &AppHandle, state: &SyncFolder, root: Option<PathBuf>) {
    let watcher = root
        .as_deref()
        .and_then(|dir| watch::start(app.clone(), dir, state.recent.clone()).ok());
    if let Ok(mut slot) = state.watcher.lock() {
        // Dropping the old watcher stops it.
        *slot = watcher;
    }
    if let Ok(mut slot) = state.root.lock() {
        *slot = root;
    }
}

/// Called once at startup: pick up the folder chosen last time.
pub fn restore(app: &AppHandle) {
    let Ok(file) = settings_file(app) else { return };
    let Some(path) = read_settings(&file).sync_folder else { return };
    apply_root(app, &app.state::<SyncFolder>(), Some(PathBuf::from(path)));
}

fn persist(app: &AppHandle, root: Option<&Path>) -> Result<(), CmdError> {
    let settings = Settings { sync_folder: root.map(|p| p.to_string_lossy().into_owned()) };
    write_settings(&settings_file(app)?, &settings)?;
    Ok(())
}

#[tauri::command]
pub async fn folder_current(state: State<'_, SyncFolder>) -> Result<Option<FolderInfo>, CmdError> {
    Ok(state.root.lock().ok().and_then(|r| r.clone()).map(|p| info(&p)))
}

/// Ask the reader for a folder with the native dialog. `None` when they cancel.
#[tauri::command]
pub async fn folder_pick(
    app: AppHandle,
    state: State<'_, SyncFolder>,
) -> Result<Option<FolderInfo>, CmdError> {
    let start = default_dialog_folder(state.root.lock().ok().and_then(|r| r.clone()));
    let dialog_app = app.clone();
    let picked = spawn_blocking(move || {
        let mut dialog = dialog_app.dialog().file().set_title("Choose your sync folder");
        if let Some(dir) = start {
            dialog = dialog.set_directory(dir);
        }
        dialog.blocking_pick_folder()
    })
    .await
    .map_err(|e| CmdError::new("io", e.to_string()))?;

    let Some(picked) = picked else { return Ok(None) };
    let path = picked.into_path().map_err(|e| CmdError::new("io", e.to_string()))?;

    let probe = path.clone();
    spawn_blocking(move || check_writable(&probe))
        .await
        .map_err(|e| CmdError::new("io", e.to_string()))??;

    persist(&app, Some(&path))?;
    apply_root(&app, &state, Some(path.clone()));
    Ok(Some(info(&path)))
}

#[tauri::command]
pub async fn folder_forget(app: AppHandle, state: State<'_, SyncFolder>) -> Result<(), CmdError> {
    persist(&app, None)?;
    apply_root(&app, &state, None);
    Ok(())
}

// --- Reading and writing files by name ------------------------------------------------------

#[tauri::command]
pub async fn folder_list(state: State<'_, SyncFolder>) -> Result<Vec<String>, CmdError> {
    let root = state.root()?;
    spawn_blocking(move || fsio::list_files(&root, is_sync_candidate))
        .await
        .map_err(|e| CmdError::new("io", e.to_string()))?
        .map_err(Into::into)
}

#[tauri::command]
pub async fn folder_read(
    state: State<'_, SyncFolder>,
    name: String,
) -> Result<Option<String>, CmdError> {
    validate_file_name(&name)?;
    if !is_sync_candidate(&name) {
        return Err(crate::names::NameError::NotSyncFile.into());
    }
    let root = state.root()?;
    spawn_blocking(move || fsio::read_text(&root, &name))
        .await
        .map_err(|e| CmdError::new("io", e.to_string()))?
        .map_err(Into::into)
}

#[tauri::command]
pub async fn folder_write(
    state: State<'_, SyncFolder>,
    name: String,
    content: String,
) -> Result<(), CmdError> {
    validate_write_name(&name)?;
    if content.len() > MAX_WRITE_BYTES {
        return Err(CmdError::new("io", "the file is too large"));
    }
    let root = state.root()?;
    let note = |name: &str| {
        if let Ok(mut recent) = state.recent.lock() {
            recent.note(name, Instant::now());
        }
    };
    note(&name);
    let written = name.clone();
    let result = spawn_blocking(move || fsio::write_atomic(&root, &name, content.as_bytes()))
        .await
        .map_err(|e| CmdError::new("io", e.to_string()))?;
    // The change Windows reports arrives when the rename lands, which can be seconds after the
    // note above if the sync client held the file (the write retries). Note it again so that
    // report is still recognised as our own.
    note(&written);
    result.map_err(Into::into)
}

/// A copy of a PDF, as raw bytes. An empty answer means it is not there (yet): Drive for desktop
/// may still be downloading it. Copies are never empty, since an empty PDF is never uploaded.
#[tauri::command]
pub async fn folder_read_bytes(
    state: State<'_, SyncFolder>,
    name: String,
) -> Result<Response, CmdError> {
    validate_pdf_copy_name(&name)?;
    let root = state.root()?;
    let bytes = spawn_blocking(move || fsio::read_binary(&root, &name, MAX_PDF_BYTES as u64))
        .await
        .map_err(|e| CmdError::new("io", e.to_string()))??;
    Ok(Response::new(bytes.unwrap_or_default()))
}

/// Writes a copy of a PDF. The bytes come as the raw body and the name in the `x-glimmark-name`
/// header, so a large PDF never takes a detour through JSON.
#[tauri::command]
pub async fn folder_write_bytes(
    state: State<'_, SyncFolder>,
    request: Request<'_>,
) -> Result<(), CmdError> {
    let encoded = request
        .headers()
        .get(NAME_HEADER)
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default();
    let name = percent_decode_str(encoded).decode_utf8_lossy().into_owned();
    validate_pdf_copy_name(&name)?;
    let bytes = body_bytes(&request)?;
    if bytes.is_empty() || bytes.len() > MAX_PDF_BYTES {
        return Err(CmdError::new("io", "the file is empty or too large"));
    }
    let content = bytes.to_vec();
    let root = state.root()?;
    if let Ok(mut recent) = state.recent.lock() {
        recent.note(&name, Instant::now());
    }
    let written = name.clone();
    let result = spawn_blocking(move || fsio::write_atomic(&root, &name, &content))
        .await
        .map_err(|e| CmdError::new("io", e.to_string()))?;
    if let Ok(mut recent) = state.recent.lock() {
        recent.note(&written, Instant::now());
    }
    result.map_err(Into::into)
}

/// Deletes a PDF copy nobody lists any more. Only copy names are accepted, so nothing else in
/// the folder can be removed. A copy that is already gone is fine.
#[tauri::command]
pub async fn folder_remove(state: State<'_, SyncFolder>, name: String) -> Result<(), CmdError> {
    validate_pdf_copy_name(&name)?;
    let root = state.root()?;
    if let Ok(mut recent) = state.recent.lock() {
        recent.note(&name, Instant::now());
    }
    spawn_blocking(move || fsio::remove_file(&root, &name))
        .await
        .map_err(|e| CmdError::new("io", e.to_string()))?
        .map_err(Into::into)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    fn exists_in(paths: &[&str]) -> impl Fn(&Path) -> bool {
        let set: HashSet<PathBuf> = paths.iter().map(PathBuf::from).collect();
        move |p| set.contains(p)
    }

    fn no_listing(_: &Path) -> Vec<PathBuf> {
        Vec::new()
    }

    #[test]
    fn prefers_an_existing_glimmark_folder() {
        let root = PathBuf::from("drive");
        let ours = root.join("Glimmark");
        let found = detect_drive_folder(
            vec![PathBuf::from("missing"), root.clone()],
            &|p| p == root || p == ours,
        );
        assert_eq!(found, Some(ours));
        assert_eq!(detect_drive_folder(vec![root.clone()], &|p| p == root), Some(root));
        assert_eq!(detect_drive_folder(vec![PathBuf::from("missing")], &|_| false), None);
    }

    #[cfg(windows)]
    mod windows {
        use super::*;

        fn find(home: Option<&Path>, paths: &[&str]) -> Option<PathBuf> {
            detect_drive_folder(drive_candidates(home, &no_listing), &exists_in(paths))
        }

        #[test]
        fn finds_the_streaming_drive() {
            assert_eq!(find(None, &["G:\\My Drive"]), Some(PathBuf::from("G:\\My Drive")));
        }

        #[test]
        fn finds_the_drive_under_another_letter() {
            assert_eq!(find(None, &["H:\\My Drive"]), Some(PathBuf::from("H:\\My Drive")));
        }

        #[test]
        fn prefers_an_existing_glimmark_folder_on_the_drive() {
            let found = find(None, &["G:\\My Drive", "G:\\My Drive\\Glimmark"]);
            assert_eq!(found, Some(PathBuf::from("G:\\My Drive\\Glimmark")));
        }

        #[test]
        fn falls_back_to_the_mirrored_folder_in_the_profile() {
            let home = PathBuf::from("C:\\Users\\sam");
            let found = find(Some(&home), &["C:\\Users\\sam\\Google Drive"]);
            assert_eq!(found, Some(PathBuf::from("C:\\Users\\sam\\Google Drive")));
        }

        #[test]
        fn finds_nothing_without_google_drive() {
            assert_eq!(find(Some(Path::new("C:\\Users\\sam")), &[]), None);
        }

        #[test]
        fn names_a_folder_and_a_drive_root() {
            assert_eq!(display_name(Path::new("G:\\My Drive\\Glimmark")), "Glimmark");
            assert_eq!(display_name(Path::new("G:\\")), "G:");
        }
    }

    #[cfg(not(windows))]
    mod mac {
        use super::*;

        const HOME: &str = "/Users/sam";
        const CLOUD: &str = "/Users/sam/Library/CloudStorage";

        fn accounts(dir: &Path) -> Vec<PathBuf> {
            if dir != Path::new(CLOUD) {
                return Vec::new();
            }
            ["OneDrive-Personal", "GoogleDrive-sam@example.com"]
                .iter()
                .map(|n| dir.join(n))
                .collect()
        }

        fn find(paths: &[&str]) -> Option<PathBuf> {
            detect_drive_folder(drive_candidates(Some(Path::new(HOME)), &accounts), &exists_in(paths))
        }

        #[test]
        fn finds_my_drive_in_cloud_storage() {
            let my_drive = "/Users/sam/Library/CloudStorage/GoogleDrive-sam@example.com/My Drive";
            assert_eq!(find(&[my_drive]), Some(PathBuf::from(my_drive)));
            let ours = format!("{my_drive}/Glimmark");
            assert_eq!(find(&[my_drive, &ours]), Some(PathBuf::from(ours)));
        }

        #[test]
        fn ignores_other_cloud_providers() {
            assert_eq!(find(&["/Users/sam/Library/CloudStorage/OneDrive-Personal"]), None);
        }

        #[test]
        fn takes_the_account_folder_when_my_drive_has_another_name() {
            let account = "/Users/sam/Library/CloudStorage/GoogleDrive-sam@example.com";
            assert_eq!(find(&[account]), Some(PathBuf::from(account)));
        }

        #[test]
        fn falls_back_to_older_drive_versions() {
            assert_eq!(
                find(&["/Volumes/GoogleDrive/My Drive"]),
                Some(PathBuf::from("/Volumes/GoogleDrive/My Drive"))
            );
            assert_eq!(
                find(&["/Users/sam/Google Drive"]),
                Some(PathBuf::from("/Users/sam/Google Drive"))
            );
        }

        #[test]
        fn finds_nothing_without_google_drive() {
            let candidates = drive_candidates(Some(Path::new(HOME)), &no_listing);
            assert_eq!(detect_drive_folder(candidates, &|_| false), None);
        }

        #[test]
        fn names_a_folder_and_the_root() {
            assert_eq!(display_name(Path::new("/Users/sam/My Drive/Glimmark")), "Glimmark");
            assert_eq!(display_name(Path::new("/")), "/");
        }
    }

    #[test]
    fn settings_round_trip_and_tolerate_garbage() {
        let dir = std::env::temp_dir().join(format!("glimmark-settings-{}", std::process::id()));
        let file = dir.join("settings.json");
        assert_eq!(read_settings(&file), Settings::default());

        let saved = Settings { sync_folder: Some("My Drive/Glimmark".into()) };
        write_settings(&file, &saved).unwrap();
        assert_eq!(read_settings(&file), saved);
        assert!(std::fs::read_to_string(&file).unwrap().contains("syncFolder"));

        std::fs::write(&file, "not json").unwrap();
        assert_eq!(read_settings(&file), Settings::default());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_missing_folder_is_reported_as_unavailable() {
        let gone = std::env::temp_dir().join("glimmark-definitely-not-here");
        assert!(!info(&gone).available);
        assert!(info(&std::env::temp_dir()).available);
    }
}
