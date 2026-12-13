//! Tell the web side when another device's file lands in the sync folder.
//!
//! Google Drive for desktop writes the files; the system reports the change (ReadDirectoryChangesW
//! on Windows, FSEvents on macOS); the app merges the new
//! highlights without waiting for the next periodic sync. If the watcher cannot start (or the
//! virtual drive does not report changes) nothing breaks: periodic sync still runs.

use crate::names::is_sync_candidate;
use notify::{EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

/// Our own writes are reported as changes too. Ignore those for a moment, so saving a
/// highlight does not trigger a pointless sync of everything.
const OWN_WRITE_WINDOW: Duration = Duration::from_secs(3);

/// Wait for a burst of changes (Drive often writes several files at once) to settle.
const DEBOUNCE: Duration = Duration::from_millis(500);

#[derive(Default)]
pub struct RecentWrites(HashMap<String, Instant>);

impl RecentWrites {
    pub fn note(&mut self, name: &str, now: Instant) {
        self.0.retain(|_, at| now.duration_since(*at) < OWN_WRITE_WINDOW);
        self.0.insert(name.to_owned(), now);
    }

    fn is_own(&self, name: &str, now: Instant) -> bool {
        self.0.get(name).is_some_and(|at| now.duration_since(*at) < OWN_WRITE_WINDOW)
    }
}

/// The sync files among `paths` that this app did not just write itself.
pub fn changed_names(paths: &[PathBuf], recent: &RecentWrites, now: Instant) -> Vec<String> {
    let mut names: Vec<String> = paths
        .iter()
        .filter_map(|p| p.file_name()?.to_str())
        .filter(|n| is_sync_candidate(n) && !recent.is_own(n, now))
        .map(str::to_owned)
        .collect();
    names.sort();
    names.dedup();
    names
}

/// Watch `root` and emit `folder-changed` (with the file names) to the web side.
pub fn start(
    app: AppHandle,
    root: &Path,
    recent: Arc<Mutex<RecentWrites>>,
) -> notify::Result<RecommendedWatcher> {
    let (tx, rx) = mpsc::channel::<Vec<String>>();

    std::thread::spawn(move || {
        while let Ok(mut names) = rx.recv() {
            // Gather everything that arrives until the folder has been quiet for a moment.
            loop {
                match rx.recv_timeout(DEBOUNCE) {
                    Ok(more) => names.extend(more),
                    Err(RecvTimeoutError::Timeout) => break,
                    Err(RecvTimeoutError::Disconnected) => return,
                }
            }
            names.sort();
            names.dedup();
            let _ = app.emit("folder-changed", names);
        }
    });

    let mut watcher = notify::recommended_watcher(move |event: notify::Result<notify::Event>| {
        let Ok(event) = event else { return };
        if matches!(event.kind, EventKind::Access(_)) {
            return;
        }
        let names = match recent.lock() {
            Ok(recent) => changed_names(&event.paths, &recent, Instant::now()),
            Err(_) => return,
        };
        if !names.is_empty() {
            let _ = tx.send(names);
        }
    })?;
    watcher.watch(root, RecursiveMode::NonRecursive)?;
    Ok(watcher)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn paths(names: &[&str]) -> Vec<PathBuf> {
        let root = std::env::temp_dir().join("My Drive").join("Glimmark");
        names.iter().map(|n| root.join(n)).collect()
    }

    #[test]
    fn reports_sync_files_only() {
        let now = Instant::now();
        let got = changed_names(
            &paths(&["a.dev.glimmark.json", "notes.txt", ".a.dev.glimmark.json.1.0.tmp"]),
            &RecentWrites::default(),
            now,
        );
        assert_eq!(got, vec!["a.dev.glimmark.json".to_string()]);
    }

    #[test]
    fn ignores_files_we_just_wrote_but_not_for_long() {
        let start = Instant::now();
        let mut recent = RecentWrites::default();
        recent.note("a.me.glimmark.json", start);
        let both = paths(&["a.me.glimmark.json", "a.other.glimmark.json"]);

        let soon = changed_names(&both, &recent, start + Duration::from_secs(1));
        assert_eq!(soon, vec!["a.other.glimmark.json".to_string()]);

        let later = changed_names(&both, &recent, start + OWN_WRITE_WINDOW + Duration::from_secs(1));
        assert_eq!(later.len(), 2);
    }

    #[test]
    fn de_duplicates_repeated_events() {
        let got = changed_names(
            &paths(&["a.x.glimmark.json", "a.x.glimmark.json"]),
            &RecentWrites::default(),
            Instant::now(),
        );
        assert_eq!(got.len(), 1);
    }
}
