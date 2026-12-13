//! File access that copes with a sync client sitting next to us.
//!
//! Google Drive for desktop opens and scans files in the folder it watches, so on Windows a rename
//! or a read can fail for a moment with "sharing violation" or "access denied". On macOS Drive is
//! a File Provider: a file that is only in the cloud is downloaded when it is first read, which can
//! time out. Those errors are transient: every operation here retries them with a growing delay
//! before giving up.

use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

/// Waits between attempts: five retries, about 2.7 s in total.
pub const RETRY_DELAYS_MS: [u64; 5] = [40, 120, 300, 700, 1500];

/// Largest sync file we will read. Real files are a few kilobytes.
pub const MAX_READ_BYTES: u64 = 16 * 1024 * 1024;

/// Windows error codes that mean "somebody else has it open right now".
#[cfg(windows)]
mod codes {
    pub const ERROR_ACCESS_DENIED: i32 = 5;
    pub const ERROR_SHARING_VIOLATION: i32 = 32;
    pub const ERROR_LOCK_VIOLATION: i32 = 33;
    pub const ERROR_USER_MAPPED_FILE: i32 = 1224;
    pub const ERROR_HANDLE_DISK_FULL: i32 = 39;
    pub const ERROR_DISK_FULL: i32 = 112;
}

/// True for errors that are worth trying again shortly.
///
/// On Windows that is mostly a sync client holding the file open (sharing violations, and the
/// "access denied" a pending delete or a scan produces). macOS has no mandatory locks: there the
/// transient ones are a busy file, an interrupted call, and a timeout while Google Drive's File
/// Provider fetches a file that is still only in the cloud.
pub fn is_transient(e: &io::Error) -> bool {
    #[cfg(windows)]
    {
        use codes::*;
        match e.raw_os_error() {
            Some(
                ERROR_ACCESS_DENIED
                | ERROR_SHARING_VIOLATION
                | ERROR_LOCK_VIOLATION
                | ERROR_USER_MAPPED_FILE,
            ) => true,
            Some(_) => false,
            None => matches!(
                e.kind(),
                io::ErrorKind::PermissionDenied
                    | io::ErrorKind::WouldBlock
                    | io::ErrorKind::Interrupted
            ),
        }
    }
    #[cfg(not(windows))]
    {
        matches!(
            e.kind(),
            io::ErrorKind::WouldBlock
                | io::ErrorKind::Interrupted
                | io::ErrorKind::ResourceBusy
                | io::ErrorKind::ExecutableFileBusy
                | io::ErrorKind::Deadlock
                | io::ErrorKind::TimedOut
        )
    }
}

pub fn is_disk_full(e: &io::Error) -> bool {
    #[cfg(windows)]
    if matches!(e.raw_os_error(), Some(codes::ERROR_DISK_FULL | codes::ERROR_HANDLE_DISK_FULL)) {
        return true;
    }
    matches!(e.kind(), io::ErrorKind::StorageFull | io::ErrorKind::QuotaExceeded)
}

/// Run `op`, retrying transient failures after each delay in `delays`. `sleep` is injected so
/// tests do not have to wait.
pub fn retry<T>(
    delays: &[Duration],
    sleep: &mut dyn FnMut(Duration),
    mut op: impl FnMut() -> io::Result<T>,
) -> io::Result<T> {
    let mut waits = delays.iter();
    loop {
        match op() {
            Ok(v) => return Ok(v),
            Err(e) if is_transient(&e) => match waits.next() {
                Some(d) => sleep(*d),
                None => return Err(e),
            },
            Err(e) => return Err(e),
        }
    }
}

fn default_delays() -> Vec<Duration> {
    RETRY_DELAYS_MS.iter().map(|ms| Duration::from_millis(*ms)).collect()
}

fn real_sleep(d: Duration) {
    std::thread::sleep(d);
}

static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

/// A hidden sibling of `name`. It ends in `.tmp`, which Google Drive does not upload.
fn temp_path(dir: &Path, name: &str) -> PathBuf {
    let n = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    dir.join(format!(".{name}.{}.{n}.tmp", std::process::id()))
}

/// Write `content` to `dir/name` so that readers see either the old file or the whole new one,
/// never half of it: write a temp file next to it, flush it to disk, then rename it over the target.
pub fn write_atomic_with(
    dir: &Path,
    name: &str,
    content: &[u8],
    delays: &[Duration],
    sleep: &mut dyn FnMut(Duration),
) -> io::Result<()> {
    let target = dir.join(name);
    let temp = temp_path(dir, name);

    let result = (|| {
        let mut file = fs::OpenOptions::new().write(true).create_new(true).open(&temp)?;
        file.write_all(content)?;
        file.sync_all()?;
        drop(file);
        retry(delays, sleep, || fs::rename(&temp, &target))
    })();

    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result
}

pub fn write_atomic(dir: &Path, name: &str, content: &[u8]) -> io::Result<()> {
    write_atomic_with(dir, name, content, &default_delays(), &mut real_sleep)
}

/// The contents of `dir/name` as text, or `None` when the file does not exist.
pub fn read_text_with(
    dir: &Path,
    name: &str,
    delays: &[Duration],
    sleep: &mut dyn FnMut(Duration),
) -> io::Result<Option<String>> {
    let path = dir.join(name);
    let read = retry(delays, sleep, || {
        let meta = fs::metadata(&path)?;
        if meta.len() > MAX_READ_BYTES {
            return Err(io::Error::new(io::ErrorKind::InvalidData, "file is too large"));
        }
        fs::read(&path)
    });
    match read {
        Ok(bytes) => String::from_utf8(bytes)
            .map(Some)
            .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

pub fn read_text(dir: &Path, name: &str) -> io::Result<Option<String>> {
    read_text_with(dir, name, &default_delays(), &mut real_sleep)
}

/// Names of the files in `dir` that `keep` accepts. Subfolders are skipped.
pub fn list_files(dir: &Path, keep: impl Fn(&str) -> bool) -> io::Result<Vec<String>> {
    let mut names = Vec::new();
    for entry in fs::read_dir(dir)? {
        let Ok(entry) = entry else { continue };
        let Ok(kind) = entry.file_type() else { continue };
        if kind.is_dir() {
            continue;
        }
        if let Some(name) = entry.file_name().to_str() {
            if keep(name) {
                names.push(name.to_owned());
            }
        }
    }
    names.sort();
    Ok(names)
}

/// The bytes of `dir/name`, or `None` when the file does not exist. Files over `max` bytes are
/// refused rather than read into memory.
pub fn read_binary(dir: &Path, name: &str, max: u64) -> io::Result<Option<Vec<u8>>> {
    let path = dir.join(name);
    let delays = default_delays();
    let read = retry(&delays, &mut real_sleep, || {
        let meta = fs::metadata(&path)?;
        if meta.len() > max {
            return Err(io::Error::new(io::ErrorKind::InvalidData, "file is too large"));
        }
        fs::read(&path)
    });
    match read {
        Ok(bytes) => Ok(Some(bytes)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

/// Deletes `dir/name`, retrying while a sync client holds it. A missing file is not an error.
pub fn remove_file(dir: &Path, name: &str) -> io::Result<()> {
    let path = dir.join(name);
    let delays = default_delays();
    match retry(&delays, &mut real_sleep, || fs::remove_file(&path)) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
        other => other,
    }
}

/// Read the bytes of a file, with the same retries.
pub fn read_bytes(path: &Path) -> io::Result<Vec<u8>> {
    let delays = default_delays();
    retry(&delays, &mut real_sleep, || fs::read(path))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;

    fn scratch(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "glimmark-test-{tag}-{}-{}",
            std::process::id(),
            TEMP_COUNTER.fetch_add(1, Ordering::Relaxed)
        ));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// The error a sync client holding the file produces on this platform.
    fn busy() -> io::Error {
        #[cfg(windows)]
        return io::Error::from_raw_os_error(codes::ERROR_SHARING_VIOLATION);
        #[cfg(not(windows))]
        return io::Error::from(io::ErrorKind::ResourceBusy);
    }

    #[test]
    fn retry_succeeds_after_transient_failures() {
        let tries = Cell::new(0);
        let mut slept = Vec::new();
        let delays = [Duration::from_millis(1), Duration::from_millis(2), Duration::from_millis(3)];
        let out = retry(
            &delays,
            &mut |d| slept.push(d),
            || {
                tries.set(tries.get() + 1);
                if tries.get() < 3 {
                    Err(busy())
                } else {
                    Ok("done")
                }
            },
        );
        assert_eq!(out.unwrap(), "done");
        assert_eq!(tries.get(), 3);
        // It waited the first two delays, in order, and no more.
        assert_eq!(slept, vec![Duration::from_millis(1), Duration::from_millis(2)]);
    }

    #[test]
    fn retry_gives_up_after_the_last_delay() {
        let tries = Cell::new(0);
        let delays = [Duration::from_millis(1), Duration::from_millis(1)];
        let out: io::Result<()> = retry(
            &delays,
            &mut |_| {},
            || {
                tries.set(tries.get() + 1);
                Err(busy())
            },
        );
        assert!(out.is_err());
        assert_eq!(tries.get(), 3, "one try plus one per delay");
    }

    #[test]
    fn retry_does_not_repeat_permanent_errors() {
        let tries = Cell::new(0);
        let delays = [Duration::from_millis(1); 4];
        let out: io::Result<()> = retry(
            &delays,
            &mut |_| {},
            || {
                tries.set(tries.get() + 1);
                Err(io::Error::from(io::ErrorKind::NotFound))
            },
        );
        assert_eq!(out.unwrap_err().kind(), io::ErrorKind::NotFound);
        assert_eq!(tries.get(), 1);
    }

    #[cfg(windows)]
    #[test]
    fn classifies_errors() {
        assert!(is_transient(&io::Error::from_raw_os_error(codes::ERROR_SHARING_VIOLATION)));
        assert!(is_transient(&io::Error::from_raw_os_error(codes::ERROR_ACCESS_DENIED)));
        assert!(!is_transient(&io::Error::from_raw_os_error(2))); // file not found
        assert!(is_disk_full(&io::Error::from_raw_os_error(codes::ERROR_DISK_FULL)));
    }

    #[cfg(unix)]
    #[test]
    fn classifies_errors() {
        // errno values are the same on macOS and Linux for these.
        const EACCES: i32 = 13;
        const EBUSY: i32 = 16;
        const ENOSPC: i32 = 28;
        const EINTR: i32 = 4;
        assert!(is_transient(&io::Error::from_raw_os_error(EBUSY)));
        assert!(is_transient(&io::Error::from_raw_os_error(EINTR)));
        assert!(!is_transient(&io::Error::from_raw_os_error(EACCES)), "permissions do not fix themselves");
        assert!(!is_transient(&io::Error::from_raw_os_error(2))); // file not found
        assert!(is_disk_full(&io::Error::from_raw_os_error(ENOSPC)));
    }

    #[test]
    fn atomic_write_creates_then_replaces() {
        let dir = scratch("write");
        write_atomic(&dir, "a.glimmark.json", b"one").unwrap();
        assert_eq!(fs::read_to_string(dir.join("a.glimmark.json")).unwrap(), "one");
        write_atomic(&dir, "a.glimmark.json", b"two and longer").unwrap();
        assert_eq!(fs::read_to_string(dir.join("a.glimmark.json")).unwrap(), "two and longer");
        // No temp file is left behind.
        let left: Vec<_> = fs::read_dir(&dir).unwrap().map(|e| e.unwrap().file_name()).collect();
        assert_eq!(left.len(), 1, "{left:?}");
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn atomic_write_cleans_up_when_the_rename_fails_for_good() {
        let dir = scratch("blocked");
        write_atomic(&dir, "a.glimmark.json", b"old").unwrap();
        // A folder in the way of the target makes the rename fail; the other files must survive.
        let blocked = "b.glimmark.json";
        fs::create_dir(dir.join(blocked)).unwrap();
        let err =
            write_atomic_with(&dir, blocked, b"new", &[Duration::from_millis(1)], &mut |_| {});
        assert!(err.is_err());
        assert_eq!(fs::read_to_string(dir.join("a.glimmark.json")).unwrap(), "old");
        let temps = fs::read_dir(&dir)
            .unwrap()
            .filter(|e| e.as_ref().unwrap().file_name().to_string_lossy().ends_with(".tmp"))
            .count();
        assert_eq!(temps, 0, "the temp file is cleaned up");
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn read_returns_none_for_a_missing_file() {
        let dir = scratch("read");
        assert_eq!(read_text(&dir, "nope.glimmark.json").unwrap(), None);
        fs::write(dir.join("x.glimmark.json"), "h\u{e9}llo").unwrap();
        assert_eq!(read_text(&dir, "x.glimmark.json").unwrap().as_deref(), Some("h\u{e9}llo"));
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn read_rejects_invalid_utf8() {
        let dir = scratch("utf8");
        fs::write(dir.join("x.glimmark.json"), [0xff, 0xfe, 0x00]).unwrap();
        let err = read_text(&dir, "x.glimmark.json").unwrap_err();
        assert_eq!(err.kind(), io::ErrorKind::InvalidData);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn binary_reads_return_bytes_none_or_refuse_large_files() {
        let dir = scratch("binary");
        assert_eq!(read_binary(&dir, "pdf.a.glimmark.pdf", 100).unwrap(), None);
        write_atomic(&dir, "pdf.a.glimmark.pdf", &[0x25, 0x50, 0xff, 0x00]).unwrap();
        assert_eq!(
            read_binary(&dir, "pdf.a.glimmark.pdf", 100).unwrap(),
            Some(vec![0x25, 0x50, 0xff, 0x00])
        );
        let err = read_binary(&dir, "pdf.a.glimmark.pdf", 3).unwrap_err();
        assert_eq!(err.kind(), io::ErrorKind::InvalidData);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn removing_a_missing_file_is_fine() {
        let dir = scratch("remove");
        write_atomic(&dir, "pdf.a.glimmark.pdf", b"x").unwrap();
        remove_file(&dir, "pdf.a.glimmark.pdf").unwrap();
        assert!(!dir.join("pdf.a.glimmark.pdf").exists());
        remove_file(&dir, "pdf.a.glimmark.pdf").unwrap();
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn list_skips_folders_and_filtered_names() {
        let dir = scratch("list");
        fs::write(dir.join("a.glimmark.json"), "{}").unwrap();
        fs::write(dir.join("b.txt"), "x").unwrap();
        fs::create_dir(dir.join("sub.glimmark.json")).unwrap();
        let names = list_files(&dir, |n| n.contains(".glimmark")).unwrap();
        assert_eq!(names, vec!["a.glimmark.json".to_string()]);
        fs::remove_dir_all(&dir).unwrap();
    }
}
