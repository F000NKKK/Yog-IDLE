use super::*;

#[test]
fn a_file_target_overrides_the_project_and_default_removes_only_the_key() {
    let mut doc: DocumentMut = "# heading\n[mod]\nid='probe'\n[script]\ntarget = 'rust' # project\n[script.files]\n\"src/A.ys\" = 'jvm' # independent\n\"src/B.ys\" = 'shared' # target\n[dependencies]\nserde='1'\n".parse().unwrap();
    let original = doc.to_string();
    assert_eq!(
        selection(&doc, Some("src/B.ys")).unwrap().project_default,
        script_target::RUST
    );
    assert_eq!(
        selection(&doc, Some("src/B.ys"))
            .unwrap()
            .override_target
            .as_deref(),
        Some(script_target::SHARED)
    );
    change(&mut doc, Some("src/B.ys"), Some(script_target::JVM)).unwrap();
    assert!(doc.to_string().contains("# target"));
    change(&mut doc, Some("src/B.ys"), None).unwrap();
    assert_eq!(
        selection(&doc, Some("src/B.ys")).unwrap().override_target,
        None
    );
    assert_eq!(
        selection(&doc, Some("src/A.ys"))
            .unwrap()
            .override_target
            .as_deref(),
        Some(script_target::JVM)
    );
    assert!(
        doc.to_string()
            .contains("\"src/A.ys\" = 'jvm' # independent")
    );
    assert!(doc.to_string().contains("target = 'rust' # project"));
    assert!(doc.to_string().contains("[dependencies]\nserde='1'"));
    assert_ne!(original, doc.to_string());
}

#[test]
fn unset_inherits_the_compiler_default_without_writing_a_section() {
    let original = "[mod]\nid = 'probe'\n";
    let mut doc: DocumentMut = original.parse().unwrap();
    assert_eq!(
        selection(&doc, Some("src/A.ys")).unwrap().project_default,
        script_manifest::DEFAULT_TARGET
    );
    change(&mut doc, Some("src/A.ys"), None).unwrap();
    assert_eq!(doc.to_string(), original);
    change(&mut doc, Some("src/A.ys"), Some(script_target::SHARED)).unwrap();
    assert!(doc.to_string().contains("[script.files]"));
    assert!(doc.to_string().contains("\"src/A.ys\""));
    change(&mut doc, None, Some(script_target::RUST)).unwrap();
    assert_eq!(
        selection(&doc, None).unwrap().project_default,
        script_target::RUST
    );
    change(&mut doc, None, None).unwrap();
    assert_eq!(
        selection(&doc, None).unwrap().project_default,
        script_manifest::DEFAULT_TARGET
    );
    assert_eq!(
        selection(&doc, Some("src/A.ys"))
            .unwrap()
            .override_target
            .as_deref(),
        Some(script_target::SHARED)
    );
}

#[test]
fn unknown_or_malformed_targets_are_not_overwritten() {
    let mut doc: DocumentMut = "[mod]\nid='probe'\n[script]\ntarget='jvm'\n"
        .parse()
        .unwrap();
    let before = doc.to_string();
    assert!(change(&mut doc, Some("src/A.ys"), Some("java")).is_err());
    assert_eq!(doc.to_string(), before);
    let mut malformed: DocumentMut = "[mod]\nid='probe'\n[script]\nfiles = 42\n".parse().unwrap();
    let before = malformed.to_string();
    assert!(change(&mut malformed, Some("src/A.ys"), Some(script_target::RUST)).is_err());
    assert_eq!(malformed.to_string(), before);
}

#[test]
fn inline_and_dotted_tables_preserve_the_same_target_semantics() {
    for original in [
        "[mod]\nid='probe'\nscript_unused=1\n",
        "script = { target = 'rust' }\n[mod]\nid='probe'\n",
        "script.target = 'rust'\n[mod]\nid='probe'\n",
    ] {
        let mut doc: DocumentMut = original.parse().unwrap();
        change(&mut doc, Some("src/A.ys"), Some(script_target::SHARED)).unwrap();
        let mut persisted: DocumentMut = doc.to_string().parse().unwrap();
        assert_eq!(
            selection(&persisted, Some("src/A.ys"))
                .unwrap()
                .override_target
                .as_deref(),
            Some(script_target::SHARED)
        );
        change(&mut persisted, Some("src/A.ys"), None).unwrap();
        let persisted: DocumentMut = persisted.to_string().parse().unwrap();
        assert_eq!(
            selection(&persisted, Some("src/A.ys"))
                .unwrap()
                .override_target,
            None
        );
    }
}

#[test]
fn actual_file_paths_are_project_relative_and_cannot_target_generated_files() {
    let root = std::env::temp_dir().join(format!("yog-idle-target-test-{}", std::process::id()));
    std::fs::create_dir_all(root.join("src/nested")).unwrap();
    std::fs::create_dir_all(root.join("obj")).unwrap();
    let source = root.join("src/nested/A.ys");
    let other = root.join("src/A.yns");
    let generated = root.join("obj/A.ys");
    for path in [&source, &other, &generated] {
        std::fs::write(path, "").unwrap();
    }
    std::fs::write(root.join(yog_ids::file::MANIFEST), "[mod]\nid='probe'\n").unwrap();
    assert_eq!(authored_path(&root, &source).unwrap(), "src/nested/A.ys");
    assert!(authored_path(&root, &other).is_err());
    assert!(authored_path(&root, &generated).is_err());
    assert!(authored_path(&root, &root.join("src/missing.ys")).is_err());
    assert_eq!(
        set(&root, Some(&source), Some(script_target::RUST))
            .unwrap()
            .override_target
            .as_deref(),
        Some(script_target::RUST)
    );
    assert_eq!(
        read(&root, Some(&source))
            .unwrap()
            .override_target
            .as_deref(),
        Some(script_target::RUST)
    );
    assert_eq!(
        set(&root, Some(&source), None).unwrap().override_target,
        None
    );
    std::fs::remove_dir_all(root).unwrap();
}
