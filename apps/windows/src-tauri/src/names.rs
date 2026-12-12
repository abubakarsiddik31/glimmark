//! File names the sync folder accepts.
//!
//! The web side only ever passes bare file names. This module is the authority on what counts as
//! one: no path separators, no `..`, no drive or stream syntax (`C:`, `name:stream`), nothing
//! Windows would reinterpret (reserved device names, trailing dots and spaces).

use std::fmt;

/// Every file Glimmark writes ends with this. See `docFileName` in `packages/core`.
pub const SYNC_SUFFIX: &str = ".glimmark.json";

/// The longest name we accept. NTFS allows 255 UTF-16 units; leave room for the temp prefix.
const MAX_LEN: usize = 200;

#[derive(Debug, PartialEq, Eq)]
pub enum NameError {
    Empty,
    TooLong,
    /// A path separator, drive colon or other character a file name cannot hold.
    InvalidChar,
    /// `.` or `..`.
    Traversal,
    /// A Windows device name such as `CON` or `NUL`.
    Reserved,
    /// Trailing dot or space, which Windows silently strips (so two names would collide).
    TrailingDotOrSpace,
    /// Not one of Glimmark's own files.
    NotSyncFile,
}

impl fmt::Display for NameError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self {
            NameError::Empty => "the file name is empty",
            NameError::TooLong => "the file name is too long",
            NameError::InvalidChar => "the file name contains a character that is not allowed",
            NameError::Traversal => "the file name is a relative path",
            NameError::Reserved => "the file name is reserved by Windows",
            NameError::TrailingDotOrSpace => "the file name ends with a dot or a space",
            NameError::NotSyncFile => "not a Glimmark sync file",
        })
    }
}

fn is_reserved_device(name: &str) -> bool {
    // The device name applies to the part before the first dot: `NUL.glimmark.json` is `NUL`.
    let stem = name.split('.').next().unwrap_or("").trim_end().to_ascii_uppercase();
    match stem.as_str() {
        "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$" => true,
        _ => {
            let b = stem.as_bytes();
            b.len() == 4
                && (stem.starts_with("COM") || stem.starts_with("LPT"))
                && b[3].is_ascii_digit()
        }
    }
}

/// Characters no Windows file name may contain (path separators and drive colon included).
const FORBIDDEN: &[char] = &['/', '\\', ':', '*', '?', '"', '<', '>', '|'];

/// A single, plain file name that is safe to join onto the sync folder.
pub fn validate_file_name(name: &str) -> Result<(), NameError> {
    if name.is_empty() {
        return Err(NameError::Empty);
    }
    if name == "." || name == ".." {
        return Err(NameError::Traversal);
    }
    if name.len() > MAX_LEN {
        return Err(NameError::TooLong);
    }
    if name.chars().any(|c| c.is_control() || FORBIDDEN.contains(&c)) {
        return Err(NameError::InvalidChar);
    }
    if name.ends_with('.') || name.ends_with(' ') {
        return Err(NameError::TrailingDotOrSpace);
    }
    if is_reserved_device(name) {
        return Err(NameError::Reserved);
    }
    Ok(())
}

/// A name this app may create or replace: `<fingerprint>.<deviceId>.glimmark.json`.
pub fn validate_write_name(name: &str) -> Result<(), NameError> {
    validate_file_name(name)?;
    if !name.ends_with(SYNC_SUFFIX) || name.len() == SYNC_SUFFIX.len() || name.starts_with('.') {
        return Err(NameError::NotSyncFile);
    }
    Ok(())
}

/// A name this app may read or list. More lenient than writing: another device's file, or a copy
/// the sync service renamed (`... .glimmark (1).json`), still has `.glimmark` in it.
pub fn is_sync_candidate(name: &str) -> bool {
    validate_file_name(name).is_ok() && !name.starts_with('.') && name.contains(".glimmark")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_real_sync_file_names() {
        let fp = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
        let name = format!("{fp}.7f3e9d52-aaaa-4bbb-8ccc-0123456789ab{SYNC_SUFFIX}");
        assert_eq!(validate_write_name(&name), Ok(()));
        assert!(is_sync_candidate(&name));
    }

    #[test]
    fn rejects_separators_and_traversal() {
        for bad in [
            "../x.glimmark.json",
            "..\\x.glimmark.json",
            "a/b.glimmark.json",
            "a\\b.glimmark.json",
            "..",
            ".",
            "/abs.glimmark.json",
            "C:\\x.glimmark.json",
            "C:x.glimmark.json",
        ] {
            assert!(validate_file_name(bad).is_err(), "{bad} should be rejected");
            assert!(validate_write_name(bad).is_err(), "{bad} should not be writable");
            assert!(!is_sync_candidate(bad), "{bad} should not be listed");
        }
        assert_eq!(validate_file_name(".."), Err(NameError::Traversal));
    }

    #[test]
    fn rejects_alternate_data_streams_and_wildcards() {
        for bad in ["a.glimmark.json:stream", "a*.glimmark.json", "a?.glimmark.json", "a|b"] {
            assert_eq!(validate_file_name(bad), Err(NameError::InvalidChar));
        }
    }

    #[test]
    fn rejects_control_characters_and_empty() {
        assert_eq!(validate_file_name(""), Err(NameError::Empty));
        assert_eq!(validate_file_name("a\0b"), Err(NameError::InvalidChar));
        assert_eq!(validate_file_name("a\nb"), Err(NameError::InvalidChar));
    }

    #[test]
    fn rejects_windows_reserved_names() {
        for bad in ["CON", "con", "NUL.glimmark.json", "com1.json", "LPT9", "Aux.txt", "prn "] {
            assert!(validate_file_name(bad).is_err(), "{bad}");
        }
        // Looks similar but is a normal name.
        assert_eq!(validate_file_name("CONSOLE.glimmark.json"), Ok(()));
        assert_eq!(validate_file_name("COM10.glimmark.json"), Ok(()));
    }

    #[test]
    fn rejects_trailing_dots_and_spaces() {
        assert_eq!(validate_file_name("a.glimmark.json."), Err(NameError::TrailingDotOrSpace));
        assert_eq!(validate_file_name("a.glimmark.json "), Err(NameError::TrailingDotOrSpace));
    }

    #[test]
    fn rejects_overlong_names() {
        let long = format!("{}{SYNC_SUFFIX}", "a".repeat(MAX_LEN));
        assert_eq!(validate_file_name(&long), Err(NameError::TooLong));
    }

    #[test]
    fn writes_only_glimmark_files() {
        assert_eq!(validate_write_name("notes.txt"), Err(NameError::NotSyncFile));
        assert_eq!(validate_write_name("x.glimmark.json.bak"), Err(NameError::NotSyncFile));
        assert_eq!(validate_write_name(SYNC_SUFFIX), Err(NameError::NotSyncFile));
        assert_eq!(validate_write_name("a.b.glimmark.json"), Ok(()));
    }

    #[test]
    fn lists_conflict_copies_but_not_temp_files() {
        assert!(is_sync_candidate("fp.dev.glimmark (1).json"));
        assert!(!is_sync_candidate(".fp.dev.glimmark.json.123.tmp"));
        assert!(!is_sync_candidate("holiday.pdf"));
        assert!(!is_sync_candidate("desktop.ini"));
    }
}
