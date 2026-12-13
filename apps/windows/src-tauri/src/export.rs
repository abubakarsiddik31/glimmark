//! Saving what the reader produces (a PDF with highlights written into it, a Markdown list of
//! highlights).
//!
//! WebView2 has no download manager worth the name, so the web side hands the bytes here and the
//! reader picks where they go with the native save dialog. Printing needs nothing from the shell:
//! the page prints through WebView2's own print preview.

use crate::error::CmdError;
use crate::fsio;
use crate::names::validate_file_name;
use percent_encoding::percent_decode_str;
use std::path::Path;
use tauri::async_runtime::spawn_blocking;
use tauri::ipc::{InvokeBody, Request};
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

/// Header carrying the suggested file name, percent-encoded because header values are ASCII.
pub(crate) const NAME_HEADER: &str = "x-glimmark-name";

pub(crate) fn body_bytes<'a>(request: &'a Request<'_>) -> Result<&'a [u8], CmdError> {
    match request.body() {
        InvokeBody::Raw(bytes) => Ok(bytes),
        InvokeBody::Json(_) => Err(CmdError::new("io", "expected the file contents as raw bytes")),
    }
}

/// The name the web side asked for, made safe to hand to a dialog or join onto a folder.
pub fn suggested_name(request: &Request<'_>) -> String {
    let encoded = request
        .headers()
        .get(NAME_HEADER)
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default();
    clean_name(&percent_decode_str(encoded).decode_utf8_lossy())
}

/// Replace what Windows does not allow in a file name; fall back to `document.pdf`.
pub fn clean_name(raw: &str) -> String {
    let name: String = raw
        .chars()
        .map(|c| if c.is_control() || "/\\:*?\"<>|".contains(c) { '_' } else { c })
        .collect();
    let name = name.trim().trim_end_matches('.').to_owned();
    if validate_file_name(&name).is_ok() {
        name
    } else {
        "document.pdf".to_owned()
    }
}

fn extension_of(name: &str) -> Option<&str> {
    Path::new(name).extension().and_then(|e| e.to_str()).filter(|e| !e.is_empty())
}

/// Show the native "Save as" dialog, then write the bytes there. Returns the chosen path, or
/// `None` when the reader cancelled.
#[tauri::command]
pub async fn save_file(app: AppHandle, request: Request<'_>) -> Result<Option<String>, CmdError> {
    let bytes = body_bytes(&request)?.to_vec();
    let name = suggested_name(&request);

    let dialog_app = app.clone();
    let suggested = name.clone();
    let chosen = spawn_blocking(move || {
        let mut dialog = dialog_app.dialog().file().set_title("Save").set_file_name(&suggested);
        if let Some(ext) = extension_of(&suggested) {
            let label = format!("{} file", ext.to_uppercase());
            dialog = dialog.add_filter(label, &[ext]);
        }
        dialog.blocking_save_file()
    })
    .await
    .map_err(|e| CmdError::new("io", e.to_string()))?;

    let Some(chosen) = chosen else { return Ok(None) };
    let path = chosen.into_path().map_err(|e| CmdError::new("io", e.to_string()))?;
    let (Some(dir), Some(file)) =
        (path.parent().map(Path::to_owned), path.file_name().map(|n| n.to_string_lossy().into_owned()))
    else {
        return Err(CmdError::new("io", "that is not a file path"));
    };

    spawn_blocking(move || fsio::write_atomic(&dir, &file, &bytes))
        .await
        .map_err(|e| CmdError::new("io", e.to_string()))??;
    Ok(Some(path.to_string_lossy().into_owned()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cleans_names_for_windows() {
        assert_eq!(clean_name("Report: Q3/Q4?.pdf"), "Report_ Q3_Q4_.pdf");
        assert_eq!(clean_name("a.pdf"), "a.pdf");
        assert_eq!(clean_name("  spaced  .pdf "), "spaced  .pdf");
    }

    #[test]
    fn falls_back_for_unusable_names() {
        assert_eq!(clean_name(""), "document.pdf");
        assert_eq!(clean_name("..."), "document.pdf");
        assert_eq!(clean_name("CON"), "document.pdf");
    }

    #[test]
    fn finds_the_extension_for_the_dialog_filter() {
        assert_eq!(extension_of("a.pdf"), Some("pdf"));
        assert_eq!(extension_of("highlights.md"), Some("md"));
        assert_eq!(extension_of("noext"), None);
    }
}
