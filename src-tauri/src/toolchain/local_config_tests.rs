use super::*;
use std::sync::{
    Arc,
    atomic::{AtomicU64, Ordering},
};
use substrate_workspace_fs::DiskPaths;

struct TestHome(PathBuf);
impl TestHome {
    fn new() -> Self {
        static SEQUENCE: AtomicU64 = AtomicU64::new(0);
        let n = SEQUENCE.fetch_add(1, Ordering::Relaxed);
        let path = std::env::temp_dir().join(format!("yog-idle-local-{}-{n}", std::process::id()));
        fs::create_dir(&path).unwrap();
        Self(path)
    }
    fn home(&self) -> Home {
        Home::at(self.0.clone())
    }
}
impl Drop for TestHome {
    fn drop(&mut self) {
        fs::remove_dir_all(&self.0).unwrap();
    }
}

#[test]
fn first_open_initializes_without_admitting_the_home_or_overwriting() {
    let root = TestHome::new();
    let home = root.home();
    let private = home.root().join("component-ownership.toml");
    fs::write(&private, "secret").unwrap();
    let workspace = Workspace::new(Arc::new(DiskPaths));
    let initialized = ensure_file(&home).unwrap();
    assert_eq!(fs::read_to_string(&initialized).unwrap(), INITIAL);
    assert_eq!(
        LocalPatch::load(&home).unwrap().settings().unwrap(),
        LocalConfig::default()
    );
    assert!(home.local().is_ok());
    assert_eq!(
        open(&home, &workspace).unwrap(),
        initialized.display().to_string()
    );
    assert!(workspace.check(&initialized).is_ok());
    assert!(workspace.check(&private).is_err());
    // Same exact Workspace check and file write used by Substrate file_write.
    workspace.check(&initialized).unwrap();
    substrate_workspace_fs::dir::write_file(
        &initialized,
        "# user comment\n[launch]\nenv = ['EXISTING=yes']\n",
    )
    .unwrap();
    let original = fs::read(&initialized).unwrap();
    assert_eq!(ensure_file(&home).unwrap(), initialized);
    assert_eq!(fs::read(&initialized).unwrap(), original);
    set(
        &home,
        Override::LaunchEnv {
            expected: vec!["EXISTING=yes".into()],
            value: vec!["EXISTING=no".into()],
        },
    )
    .unwrap();
    workspace.check(&initialized).unwrap();
    substrate_workspace_fs::dir::write_file(&initialized, "# saved again\n").unwrap();
    assert_eq!(fs::read_to_string(&initialized).unwrap(), "# saved again\n");
    assert!(workspace.check(&private).is_err());
}

#[test]
fn simultaneous_first_opens_do_not_clobber_the_document() {
    let root = TestHome::new();
    let home = root.home();
    std::thread::scope(|scope| {
        let threads: Vec<_> = (0..8)
            .map(|_| scope.spawn(|| ensure_file(&home).unwrap()))
            .collect();
        for thread in threads {
            assert_eq!(thread.join().unwrap(), home.local_file());
        }
    });
    assert_eq!(fs::read_to_string(home.local_file()).unwrap(), INITIAL);
}

#[test]
fn settings_edit_preserves_user_sections_and_matches_actual_loader() {
    let root = TestHome::new();
    let home = root.home();
    let jdk = home.root().join("jdk17");
    fs::create_dir_all(jdk.join("bin")).unwrap();
    for tool in ["java", "javac"] {
        fs::write(
            jdk.join("bin")
                .join(format!("{tool}{}", std::env::consts::EXE_SUFFIX)),
            "fixture",
        )
        .unwrap();
    }
    let original = "# user comment\n[java]\n21 = 'jdk21' # keep this\n\n[run.prism]\ncommand = 'prism'\n\n[unknown]\nvalue = 42\n";
    fs::write(home.local_file(), original).unwrap();
    let mut patch = LocalPatch::load(&home).unwrap();
    patch
        .apply(
            &home,
            Override::Jdk {
                major: 17,
                expected: String::new(),
                value: "jdk17".into(),
            },
        )
        .unwrap();
    patch
        .apply(
            &home,
            Override::Loader {
                expected: String::new(),
                value: ".".into(),
            },
        )
        .unwrap();
    patch
        .apply(
            &home,
            Override::LaunchEnv {
                expected: Vec::new(),
                value: vec!["__NV_PRIME_RENDER_OFFLOAD=1".into()],
            },
        )
        .unwrap();
    let config = patch.commit().unwrap();
    assert_eq!(config.java[&17], "jdk17");
    let text = fs::read_to_string(home.local_file()).unwrap();
    assert!(text.contains("21 = 'jdk21' # keep this"));
    assert!(text.contains("[run.prism]\ncommand = 'prism'"));
    assert!(text.contains("[unknown]\nvalue = 42"));
    // The loader may reject future/unknown sections, but the form never drops them.
    let mut doc = text.parse::<DocumentMut>().unwrap();
    doc.remove("unknown");
    fs::write(home.local_file(), doc.to_string()).unwrap();
    let local = home.local().unwrap();
    assert_eq!(local.jdk(17), Some(jdk.as_path()));
    assert_eq!(
        local.env,
        [("__NV_PRIME_RENDER_OFFLOAD".into(), "1".into())]
    );
    let mut patch = LocalPatch::load(&home).unwrap();
    patch
        .apply(
            &home,
            Override::Jdk {
                major: 17,
                expected: "jdk17".into(),
                value: String::new(),
            },
        )
        .unwrap();
    assert!(!patch.commit().unwrap().java.contains_key(&17));
    assert_eq!(home.local().unwrap().jdk(17), None);
}

#[test]
fn rejects_stale_field_or_document_without_losing_external_edit() {
    let root = TestHome::new();
    let home = root.home();
    fs::write(home.local_file(), "[sdk]\nloader='current'\n").unwrap();
    let mut patch = LocalPatch::load(&home).unwrap();
    assert!(
        patch
            .apply(
                &home,
                Override::Loader {
                    expected: "older".into(),
                    value: String::new()
                }
            )
            .is_err()
    );
    patch
        .apply(
            &home,
            Override::Loader {
                expected: "current".into(),
                value: String::new(),
            },
        )
        .unwrap();
    let external = "# external update\n[sdk]\nloader='new'\n";
    fs::write(home.local_file(), external).unwrap();
    assert!(patch.commit().is_err());
    assert_eq!(fs::read_to_string(home.local_file()).unwrap(), external);
}

#[test]
fn invalid_toml_and_non_files_are_not_replaced() {
    let root = TestHome::new();
    let home = root.home();
    fs::write(home.local_file(), "[incomplete").unwrap();
    assert!(LocalPatch::load(&home).is_err());
    assert_eq!(
        fs::read_to_string(home.local_file()).unwrap(),
        "[incomplete"
    );
    fs::remove_file(home.local_file()).unwrap();
    fs::create_dir(home.local_file()).unwrap();
    assert!(ensure_file(&home).is_err());
    assert!(home.local_file().is_dir());
}
