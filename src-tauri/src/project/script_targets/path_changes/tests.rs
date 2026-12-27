use super::*;
use yog_ids::script_target;

fn mod_at(base: &Path) {
    std::fs::create_dir_all(base.join("src/a")).unwrap();
    std::fs::create_dir_all(base.join("src/ab")).unwrap();
    std::fs::write(base.join(yog_ids::file::MANIFEST), "[mod]\nid='probe'\n[script]\ntarget='jvm'\n[script.files]\n\"src/a/One.ys\"='rust' # one\n\"src/a/Two.ys\"='shared'\n\"src/ab/Other.ys\"='jvm'\n").unwrap();
    for file in ["src/a/One.ys", "src/a/Two.ys", "src/ab/Other.ys"] {
        std::fs::write(base.join(file), "class Probe {}").unwrap();
    }
}

fn read_target(root: &Path, path: &str) -> Option<String> {
    super::super::read(root, Some(&root.join(path)))
        .unwrap()
        .override_target
}

#[test]
fn actual_file_and_folder_renames_keep_independent_targets() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    mod_at(root);
    let allowed = |path: &Path| {
        if path.starts_with(root) {
            Ok(())
        } else {
            Err("outside".into())
        }
    };
    rename(
        &root.join("src/a/One.ys"),
        &root.join("src/a/Renamed.ys"),
        allowed,
    )
    .unwrap();
    assert_eq!(
        read_target(root, "src/a/Renamed.ys").as_deref(),
        Some(script_target::RUST)
    );
    rename(&root.join("src/a"), &root.join("src/b"), allowed).unwrap();
    assert_eq!(
        read_target(root, "src/b/Renamed.ys").as_deref(),
        Some(script_target::RUST)
    );
    assert_eq!(
        read_target(root, "src/b/Two.ys").as_deref(),
        Some(script_target::SHARED)
    );
    assert_eq!(
        read_target(root, "src/ab/Other.ys").as_deref(),
        Some(script_target::JVM)
    );
    let manifest = std::fs::read_to_string(root.join(yog_ids::file::MANIFEST)).unwrap();
    assert!(manifest.contains("# one"));
    assert!(!manifest.contains("src/a/"));
    remove(&root.join("src/b"), allowed).unwrap();
    assert!(!root.join("src/b").exists());
    let manifest = std::fs::read_to_string(root.join(yog_ids::file::MANIFEST)).unwrap();
    assert!(!manifest.contains("src/b/"));
    assert!(manifest.contains("src/ab/Other.ys"));
}

#[test]
fn cross_project_move_keeps_override_and_out_of_source_move_drops_it() {
    let dir = tempfile::tempdir().unwrap();
    let a = dir.path().join("a");
    let b = dir.path().join("b");
    mod_at(&a);
    mod_at(&b);
    let allowed = |path: &Path| {
        if path.starts_with(dir.path()) {
            Ok(())
        } else {
            Err("outside".into())
        }
    };
    rename(
        &a.join("src/a/One.ys"),
        &b.join("src/Transferred.ys"),
        allowed,
    )
    .unwrap();
    assert_eq!(
        read_target(&b, "src/Transferred.ys").as_deref(),
        Some(script_target::RUST)
    );
    let manifest = std::fs::read_to_string(a.join(yog_ids::file::MANIFEST)).unwrap();
    assert!(!manifest.contains("src/a/One.ys"));
    rename(
        &b.join("src/Transferred.ys"),
        &b.join("Transferred.ys"),
        allowed,
    )
    .unwrap();
    let manifest = std::fs::read_to_string(b.join(yog_ids::file::MANIFEST)).unwrap();
    assert!(!manifest.contains("src/Transferred.ys"));
    assert!(b.join("Transferred.ys").is_file());
}

#[test]
fn occupied_destination_and_manifest_conflict_do_not_change_files() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    mod_at(root);
    let allowed = |path: &Path| {
        if path.starts_with(root) {
            Ok(())
        } else {
            Err("outside".into())
        }
    };
    let manifest_path = root.join(yog_ids::file::MANIFEST);
    let before = std::fs::read_to_string(&manifest_path).unwrap();
    assert!(
        rename(
            &root.join("src/a/One.ys"),
            &root.join("src/a/Two.ys"),
            allowed
        )
        .is_err()
    );
    assert_eq!(std::fs::read_to_string(&manifest_path).unwrap(), before);
    let mut stale = before.clone();
    stale.push_str("\"src/Collision.ys\" = 'shared'\n");
    std::fs::write(&manifest_path, &stale).unwrap();
    assert!(
        rename(
            &root.join("src/a/One.ys"),
            &root.join("src/Collision.ys"),
            allowed
        )
        .is_err()
    );
    assert!(root.join("src/a/One.ys").is_file());
    assert!(!root.join("src/Collision.ys").exists());
    assert_eq!(std::fs::read_to_string(&manifest_path).unwrap(), stale);
}

#[test]
fn stale_manifest_cannot_be_overwritten_by_a_prepared_edit() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    mod_at(root);
    let allowed = |path: &Path| {
        if path.starts_with(root) {
            Ok(())
        } else {
            Err("outside".into())
        }
    };
    let prepared = plan(&root.join("src/a"), Some(&root.join("src/b")), &allowed).unwrap();
    let path = root.join(yog_ids::file::MANIFEST);
    let modified = format!(
        "# external change\n{}",
        std::fs::read_to_string(&path).unwrap()
    );
    std::fs::write(&path, &modified).unwrap();
    assert!(apply(&prepared, false).is_err());
    assert_eq!(std::fs::read_to_string(&path).unwrap(), modified);
}

#[test]
fn failed_deletion_restores_the_original_manifest_bytes() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    mod_at(root);
    let allowed = |path: &Path| {
        if path.starts_with(root) {
            Ok(())
        } else {
            Err("outside".into())
        }
    };
    let path = root.join("src/a/One.ys");
    std::fs::remove_file(&path).unwrap();
    let manifest = root.join(yog_ids::file::MANIFEST);
    let before = std::fs::read_to_string(&manifest).unwrap();
    assert!(remove(&path, allowed).is_err());
    assert_eq!(std::fs::read_to_string(manifest).unwrap(), before);
}
