//! Links that leave the app open in the default browser. The app window never navigates away from
//! its own pages, so a stray link cannot turn the reader into a web browser.

use crate::error::CmdError;
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Manager, Url, Wry};
use tauri_plugin_opener::OpenerExt;

/// Pages the window may show: the bundled app, and in development the Vite server.
pub fn is_app_url(url: &Url, dev: bool) -> bool {
    match url.scheme() {
        "tauri" | "about" | "blob" | "data" => true,
        "http" | "https" => match url.host_str() {
            Some("tauri.localhost") => true,
            Some("localhost" | "127.0.0.1") => dev,
            _ => false,
        },
        _ => false,
    }
}

/// What may be handed to the system: web pages and mail links, nothing that runs a program.
pub fn is_openable_externally(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https" | "mailto")
}

fn open(app: &AppHandle, url: &Url) {
    if is_openable_externally(url) {
        let _ = app.opener().open_url(url.as_str(), None::<&str>);
    }
}

#[tauri::command]
pub async fn open_external(app: AppHandle, url: String) -> Result<(), CmdError> {
    let parsed = Url::parse(&url).map_err(|e| CmdError::new("invalid-name", e.to_string()))?;
    if !is_openable_externally(&parsed) {
        return Err(CmdError::new("not-allowed", "Only web and mail links can be opened"));
    }
    open(&app, &parsed);
    Ok(())
}

/// Blocks navigation to anything that is not the app, sending web links to the browser instead.
pub fn navigation_guard() -> TauriPlugin<Wry> {
    Builder::new("glimmark-navigation")
        .on_navigation(|webview, url| {
            if is_app_url(url, cfg!(debug_assertions)) {
                return true;
            }
            open(webview.app_handle(), url);
            false
        })
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(s: &str) -> Url {
        Url::parse(s).unwrap()
    }

    #[test]
    fn allows_the_bundled_app() {
        assert!(is_app_url(&url("http://tauri.localhost/"), false));
        assert!(is_app_url(&url("tauri://localhost/index.html"), false));
        assert!(is_app_url(&url("about:blank"), false));
    }

    #[test]
    fn allows_the_dev_server_only_in_development() {
        assert!(is_app_url(&url("http://localhost:1420/"), true));
        assert!(!is_app_url(&url("http://localhost:1420/"), false));
    }

    #[test]
    fn blocks_everything_else() {
        assert!(!is_app_url(&url("https://example.com/"), true));
        assert!(!is_app_url(&url("http://tauri.localhost.evil.com/"), true));
        assert!(!is_app_url(&url("file:///C:/Windows/notepad.exe"), true));
    }

    #[test]
    fn opens_only_web_and_mail_links_outside() {
        assert!(is_openable_externally(&url("https://glimmark.dev/")));
        assert!(is_openable_externally(&url("mailto:a@b.co")));
        assert!(!is_openable_externally(&url("file:///C:/Windows/notepad.exe")));
        assert!(!is_openable_externally(&url("ms-msdt:/id")));
        assert!(!is_openable_externally(&url("javascript:alert(1)")));
    }
}
