fn main() {
    // Listing the commands here makes each one a permission (`allow-folder-list`, ...) that the
    // capability file must grant, so the web side gets exactly the commands it needs.
    let commands = &[
        "folder_current",
        "folder_pick",
        "folder_forget",
        "folder_list",
        "folder_read",
        "folder_write",
        "folder_read_bytes",
        "folder_write_bytes",
        "folder_remove",
        "pdf_pick",
        "pdf_read",
        "pdf_pending",
        "save_file",
        "print_pdf",
        "open_external",
    ];
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(commands)),
    )
    .expect("failed to run tauri-build");
}
