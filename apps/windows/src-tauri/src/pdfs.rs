//! PDFs that reach the app from outside: the open dialog, a double-click ("Open with Glimmark"),
//! the command line, or a second copy of the app being started.
//!
//! The web side can read a PDF only if this process handed it out first (`OpenFiles::grant`).
//! A path it makes up, or one it learned some other way, is refused.

use crate::error::CmdError;
use crate::fsio;
use serde::Serialize;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::async_runtime::spawn_blocking;
use tauri::ipc::Response;
use tauri::{AppHandle, Emitter, Manager, State, Url};
use tauri_plugin_dialog::DialogExt;

#[derive(Default)]
pub struct OpenFiles {
    granted: Mutex<HashSet<PathBuf>>,
    pending: Mutex<Vec<PathBuf>>,
}

#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct PdfInfo {
    pub path: String,
    pub name: String,
    pub size: u64,
}

pub fn is_pdf_path(path: &Path) -> bool {
    path.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case("pdf"))
}

/// The PDF paths among command-line arguments. `args[0]` is the program itself. Flags and other
/// kinds of files are ignored; relative paths are resolved against `cwd` (the directory the
/// launching process was in, which for a second instance is not ours).
pub fn pdf_paths_from_args(args: &[String], cwd: Option<&Path>) -> Vec<PathBuf> {
    args.iter()
        .skip(1)
        .filter(|a| !a.starts_with('-'))
        .map(|a| a.trim().trim_matches('"'))
        .map(file_url_or_path)
        .filter(|p| is_pdf_path(p))
        .map(|p| match cwd {
            Some(cwd) if p.is_relative() => cwd.join(p),
            _ => p,
        })
        .collect()
}

/// A `file://` URL as a path (percent-decoded, `C:\\...` on Windows, `/...` elsewhere), or the
/// argument itself.
fn file_url_or_path(arg: &str) -> PathBuf {
    if arg.starts_with("file:") {
        if let Ok(path) = Url::parse(arg).map_err(|_| ()).and_then(|u| u.to_file_path()) {
            return path;
        }
    }
    PathBuf::from(arg)
}

/// The PDFs among the URLs macOS hands over when the reader opens files with Glimmark in
/// Finder. Other platforms put them on the command line instead.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub fn pdf_paths_from_urls(urls: &[Url]) -> Vec<PathBuf> {
    urls.iter().filter_map(|u| u.to_file_path().ok()).filter(|p| is_pdf_path(p)).collect()
}

impl OpenFiles {
    /// Allow the web side to read `path`. Returns its description, or `None` when it is not a
    /// readable PDF file.
    pub fn grant(&self, path: &Path) -> Option<PdfInfo> {
        if !is_pdf_path(path) {
            return None;
        }
        let meta = std::fs::metadata(path).ok().filter(|m| m.is_file())?;
        let canonical = std::fs::canonicalize(path).ok()?;
        self.granted.lock().ok()?.insert(canonical);
        Some(PdfInfo {
            path: path.to_string_lossy().into_owned(),
            name: path.file_name()?.to_string_lossy().into_owned(),
            size: meta.len(),
        })
    }

    fn is_granted(&self, path: &Path) -> bool {
        std::fs::canonicalize(path)
            .ok()
            .is_some_and(|p| self.granted.lock().is_ok_and(|g| g.contains(&p)))
    }

    pub fn push_pending(&self, paths: Vec<PathBuf>) {
        if let Ok(mut pending) = self.pending.lock() {
            pending.extend(paths);
        }
    }

    pub fn take_pending(&self) -> Vec<PdfInfo> {
        let taken = self.pending.lock().map(|mut p| std::mem::take(&mut *p)).unwrap_or_default();
        taken.iter().filter_map(|p| self.grant(p)).collect()
    }
}

/// Remember the PDFs named in `args` and tell the web side to come and get them. Used for the
/// first launch and for every later launch the single-instance plugin redirects here.
pub fn handle_launch_args(app: &AppHandle, args: &[String], cwd: Option<&Path>) {
    handle_paths(app, pdf_paths_from_args(args, cwd));
}

/// Remember `paths` and tell the web side to come and get them. When the app was just started
/// for them, the web side is not listening yet; it asks for pending files once it has loaded.
pub fn handle_paths(app: &AppHandle, paths: Vec<PathBuf>) {
    if paths.is_empty() {
        return;
    }
    app.state::<OpenFiles>().push_pending(paths);
    let _ = app.emit("open-files", ());
}

#[tauri::command]
pub async fn pdf_pick(app: AppHandle, state: State<'_, OpenFiles>) -> Result<Vec<PdfInfo>, CmdError> {
    let dialog_app = app.clone();
    let picked = spawn_blocking(move || {
        dialog_app
            .dialog()
            .file()
            .set_title("Open PDF")
            .add_filter("PDF documents", &["pdf"])
            .blocking_pick_files()
    })
    .await
    .map_err(|e| CmdError::new("io", e.to_string()))?;

    Ok(picked
        .unwrap_or_default()
        .into_iter()
        .filter_map(|f| f.into_path().ok())
        .filter_map(|p| state.grant(&p))
        .collect())
}

/// The PDF's bytes, as raw binary (no JSON detour for a large file).
#[tauri::command]
pub async fn pdf_read(state: State<'_, OpenFiles>, path: String) -> Result<Response, CmdError> {
    let path = PathBuf::from(path);
    if !state.is_granted(&path) {
        return Err(CmdError::new("not-allowed", "That file was not opened through Glimmark"));
    }
    let bytes = spawn_blocking(move || fsio::read_bytes(&path))
        .await
        .map_err(|e| CmdError::new("io", e.to_string()))??;
    Ok(Response::new(bytes))
}

/// PDFs that arrived on the command line since the last call.
#[tauri::command]
pub async fn pdf_pending(state: State<'_, OpenFiles>) -> Result<Vec<PdfInfo>, CmdError> {
    Ok(state.take_pending())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn ignores_the_program_and_flags() {
        let got = pdf_paths_from_args(&args(&["glimmark.exe", "--flag", "C:\\a\\b.pdf"]), None);
        assert_eq!(got, vec![PathBuf::from("C:\\a\\b.pdf")]);
    }

    #[test]
    fn keeps_only_pdfs_in_any_letter_case() {
        let got = pdf_paths_from_args(
            &args(&["g.exe", "x.PDF", "notes.txt", "y.Pdf", "pdf", "z.pdf.exe"]),
            None,
        );
        assert_eq!(got, vec![PathBuf::from("x.PDF"), PathBuf::from("y.Pdf")]);
    }

    #[cfg(windows)]
    #[test]
    fn resolves_relative_paths_against_the_launch_directory() {
        let cwd = PathBuf::from("D:\\papers");
        let got = pdf_paths_from_args(
            &args(&["g.exe", "a.pdf", "C:\\abs\\b.pdf"]),
            Some(&cwd),
        );
        assert_eq!(got, vec![PathBuf::from("D:\\papers\\a.pdf"), PathBuf::from("C:\\abs\\b.pdf")]);
    }

    #[cfg(windows)]
    #[test]
    fn strips_quotes_and_file_urls() {
        let got = pdf_paths_from_args(&args(&["g.exe", "\"C:\\my papers\\a.pdf\"", "file:///C:/b%20c.pdf"]), None);
        assert_eq!(got, vec![PathBuf::from("C:\\my papers\\a.pdf"), PathBuf::from("C:\\b c.pdf")]);
    }

    #[cfg(unix)]
    #[test]
    fn resolves_relative_paths_against_the_launch_directory() {
        let cwd = PathBuf::from("/Users/sam/papers");
        let got = pdf_paths_from_args(&args(&["glimmark", "a.pdf", "/abs/b.pdf"]), Some(&cwd));
        assert_eq!(got, vec![PathBuf::from("/Users/sam/papers/a.pdf"), PathBuf::from("/abs/b.pdf")]);
    }

    #[cfg(unix)]
    #[test]
    fn strips_quotes_and_file_urls() {
        let got = pdf_paths_from_args(
            &args(&["glimmark", "\"/Users/sam/my papers/a.pdf\"", "file:///Users/sam/b%20c.pdf"]),
            None,
        );
        assert_eq!(
            got,
            vec![PathBuf::from("/Users/sam/my papers/a.pdf"), PathBuf::from("/Users/sam/b c.pdf")]
        );
    }

    #[cfg(unix)]
    #[test]
    fn takes_pdfs_from_finder_urls() {
        let urls = [
            Url::parse("file:///Users/sam/My%20Papers/a.pdf").unwrap(),
            Url::parse("file:///Users/sam/notes.txt").unwrap(),
            Url::parse("https://example.com/b.pdf").unwrap(),
        ];
        assert_eq!(pdf_paths_from_urls(&urls), vec![PathBuf::from("/Users/sam/My Papers/a.pdf")]);
    }

    #[test]
    fn no_arguments_means_no_files() {
        assert!(pdf_paths_from_args(&args(&["g.exe"]), None).is_empty());
        assert!(pdf_paths_from_args(&[], None).is_empty());
    }

    #[test]
    fn only_granted_files_can_be_read() {
        let dir = std::env::temp_dir().join(format!("glimmark-pdfs-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let pdf = dir.join("a.pdf");
        let other = dir.join("b.pdf");
        std::fs::write(&pdf, b"%PDF-1.4").unwrap();
        std::fs::write(&other, b"%PDF-1.4").unwrap();

        let files = OpenFiles::default();
        assert!(!files.is_granted(&pdf), "nothing is readable before it is handed out");

        let info = files.grant(&pdf).unwrap();
        assert_eq!(info.name, "a.pdf");
        assert_eq!(info.size, 8);
        assert!(files.is_granted(&pdf));
        assert!(!files.is_granted(&other), "a sibling was never granted");
        // The same file under a different spelling of its path is the same file.
        assert!(files.is_granted(&dir.join(".").join("a.pdf")));

        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn refuses_to_grant_non_pdfs_and_missing_files() {
        let files = OpenFiles::default();
        assert!(files.grant(Path::new("C:\\Windows\\notepad.exe")).is_none());
        assert!(files.grant(Path::new("C:\\no\\such\\file.pdf")).is_none());
    }

    #[test]
    fn pending_files_are_handed_out_once() {
        let dir = std::env::temp_dir().join(format!("glimmark-pending-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let pdf = dir.join("a.pdf");
        std::fs::write(&pdf, b"%PDF").unwrap();

        let files = OpenFiles::default();
        files.push_pending(vec![pdf.clone(), dir.join("gone.pdf")]);
        let first = files.take_pending();
        assert_eq!(first.len(), 1, "the missing file is dropped");
        assert!(files.take_pending().is_empty());
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
