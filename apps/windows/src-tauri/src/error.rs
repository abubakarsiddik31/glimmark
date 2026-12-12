//! The error every command answers with. The web side turns `code` into the error names the shared
//! sync engine already understands (see `apps/windows/src/folder.ts`).

use crate::fsio;
use crate::names::NameError;
use serde::Serialize;
use std::io;

#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct CmdError {
    /// One of: `no-folder`, `invalid-name`, `not-found`, `full`, `busy`, `denied`, `not-allowed`,
    /// `cancelled`, `io`.
    pub code: &'static str,
    pub message: String,
}

impl CmdError {
    pub fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self { code, message: message.into() }
    }

    pub fn no_folder() -> Self {
        Self::new("no-folder", "No sync folder has been chosen")
    }
}

impl From<NameError> for CmdError {
    fn from(e: NameError) -> Self {
        Self::new("invalid-name", e.to_string())
    }
}

impl From<io::Error> for CmdError {
    fn from(e: io::Error) -> Self {
        let code = if e.kind() == io::ErrorKind::NotFound {
            "not-found"
        } else if fsio::is_disk_full(&e) {
            "full"
        } else if fsio::is_transient(&e) {
            // Still locked after every retry, or access really is denied.
            if e.kind() == io::ErrorKind::PermissionDenied {
                "denied"
            } else {
                "busy"
            }
        } else {
            "io"
        };
        Self::new(code, e.to_string())
    }
}

impl From<tauri::Error> for CmdError {
    fn from(e: tauri::Error) -> Self {
        Self::new("io", e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_io_errors_to_codes() {
        let code = |e: io::Error| CmdError::from(e).code;
        assert_eq!(code(io::Error::from(io::ErrorKind::NotFound)), "not-found");
        assert_eq!(code(io::Error::from_raw_os_error(112)), "full");
        assert_eq!(code(io::Error::from_raw_os_error(32)), "busy");
        assert_eq!(code(io::Error::from_raw_os_error(5)), "denied");
        assert_eq!(code(io::Error::from(io::ErrorKind::InvalidData)), "io");
    }

    #[test]
    fn name_errors_are_invalid_name() {
        assert_eq!(CmdError::from(NameError::Traversal).code, "invalid-name");
    }

    #[test]
    fn serializes_for_the_web_side() {
        let json = serde_json::to_string(&CmdError::no_folder()).unwrap();
        assert_eq!(json, r#"{"code":"no-folder","message":"No sync folder has been chosen"}"#);
    }
}
