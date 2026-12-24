use super::*;
#[cfg(unix)]
#[test]
fn rejects_stale_receipt_and_distinguishes_lsp_support() {
    use std::{fs, os::unix::fs::PermissionsExt};
    let root = std::env::temp_dir().join(format!("idle-taplo-{}", std::process::id()));
    fs::create_dir_all(&root).unwrap();
    let exe = root.join("taplo");
    fs::write(&exe,"#!/bin/sh\ncase \"$1\" in --version) echo 'taplo 0.10.0';; lsp) exit 0;; *) exit 1;; esac\n").unwrap();
    fs::set_permissions(&exe, fs::Permissions::from_mode(0o755)).unwrap();
    assert_eq!(
        verified_command(&exe, Some("0.10.0"))
            .unwrap()
            .get_program(),
        exe.as_os_str()
    );
    assert!(verify_lsp(verified_command(&exe, Some("0.10.0")).unwrap()).is_ok());
    assert!(verified_command(&exe, Some("0.10.1")).is_err());
    fs::write(
        &exe,
        "#!/bin/sh\ncase \"$1\" in --version) echo 'taplo 0.10.0';; *) exit 1;; esac\n",
    )
    .unwrap();
    assert!(verify_lsp(verified_command(&exe, Some("0.10.0")).unwrap()).is_err());
    fs::write(&exe, "#!/bin/sh\necho 'taplo 0.9.3'\n").unwrap();
    assert!(verified_command(&exe, None).is_err());
    fs::remove_dir_all(root).unwrap();
}
