//! Exercise the real child-mode entry point without opening an IDE window.
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Output, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};

use serde_json::{Value, json};

fn product() -> String {
    let product = std::env::var("YOG_TEST_PRODUCT").unwrap_or_else(|_| "yog.idle".into());
    assert!(matches!(product.as_str(), "yog.idle" | "yog.idle.nightly"));
    product
}

struct Fixture(PathBuf);

impl Fixture {
    fn new() -> Self {
        static NEXT: AtomicU64 = AtomicU64::new(0);
        let path = std::env::temp_dir().join(format!(
            "idle-dispatch-{}-{}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        ));
        let _ = std::fs::remove_dir_all(&path);
        std::fs::create_dir_all(&path).unwrap();
        Self(path)
    }

    fn program(&self, marker: &str) -> PathBuf {
        self.named_program(marker, "yog-script-analyzer")
    }

    fn named_program(&self, marker: &str, program: &str) -> PathBuf {
        let path = self
            .0
            .join(marker)
            .join(format!("{program}{}", std::env::consts::EXE_SUFFIX));
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let compiler = std::env::var_os("RUSTC").unwrap_or_else(|| "rustc".into());
        let source =
            Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/profile_analyzer.rs");
        let output = Command::new(compiler)
            .arg("--edition=2024")
            .arg(source)
            .arg("-o")
            .arg(&path)
            .output()
            .expect("compile native analyzer fixture");
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        path
    }

    fn select_tools(&self, cli_version: &str, cli: &Path, analyzer_version: &str, analyzer: &Path) {
        let product = product();
        std::fs::write(self.0.join(yog_home::profile::FILE), format!(
            "[selections.'{product}'.versions]\n'yog.cli' = ['{cli_version}']\n'yog.script.analyzer' = ['{analyzer_version}']\n[[external.'{product}']]\nid = 'yog.cli'\nversion = '{cli_version}'\npath = {:?}\n[[external.'{product}']]\nid = 'yog.script.analyzer'\nversion = '{analyzer_version}'\npath = {:?}\n",
            cli.to_string_lossy(), analyzer.to_string_lossy()
        )).unwrap();
    }

    fn select_component(&self, component: &str, version: &str, path: &Path) {
        let product = product();
        std::fs::write(self.0.join(yog_home::profile::FILE), format!(
            "[selections.'{product}'.versions]\n'{component}' = ['{version}']\n[[external.'{product}']]\nid = '{component}'\nversion = '{version}'\npath = {:?}\n",
            path.to_string_lossy()
        )).unwrap();
    }

    fn command(&self, path: &Path) -> Command {
        let mut command = self.command_for(path, "yog");
        command.args(["services", "lsp"]);
        command
    }

    fn command_for(&self, path: &Path, program: &str) -> Command {
        let binary = std::env::var_os("YOG_IDLE_BINARY")
            .unwrap_or_else(|| env!("CARGO_BIN_EXE_yog-idle-tauri").into());
        let mut command = Command::new(binary);
        command
            .args(["--yog-profile-tool", program])
            .env(yog_ids::env::HOME, &self.0)
            .env(yog_home::profile::PRODUCT_ENV, product())
            .env("PATH", path)
            .env("CARGO_HOME", self.0.join("cargo-home"))
            .env_remove("CARGO_INSTALL_ROOT")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped());
        command
    }

    fn invoke(&self, path: &Path, input: Option<&[u8]>) -> Output {
        let mut child = self.command(path).stderr(Stdio::piped()).spawn().unwrap();
        let mut stdin = child.stdin.take().unwrap();
        if let Some(input) = input {
            stdin.write_all(input).unwrap();
        }
        drop(stdin);
        child.wait_with_output().unwrap()
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

#[test]
fn the_next_lsp_launch_reads_the_changed_product_profile() {
    let fixture = Fixture::new();
    let first = fixture.program("one");
    let second = fixture.program("two");
    let first_cli = fixture.named_program("one", "yog");
    let second_cli = fixture.named_program("two", "yog");
    let fallback = first.parent().unwrap();
    fixture.select_tools("0.63.1", &first_cli, "0.1.4", &first);
    let output = fixture.invoke(fallback, Some(b"frame\n"));
    assert!(output.status.success());
    assert_eq!(output.stdout, b"one frame\n");
    fixture.select_tools("0.63.2", &second_cli, "0.1.5", &second);
    let output = fixture.invoke(fallback, Some(b"frame\n"));
    assert!(output.status.success());
    assert_eq!(output.stdout, b"two frame\n");
    let output = fixture.invoke(fallback, Some(b"fail\n"));
    assert_eq!(output.status.code(), Some(7));
    assert!(output.stdout.is_empty());
    assert_eq!(
        String::from_utf8_lossy(&output.stderr).trim(),
        "two failure"
    );

    fixture.select_tools("0.63.2", &second_cli, "0.1.6", &second);
    let output = fixture.invoke(fallback, None);
    assert!(!output.status.success());
    assert!(String::from_utf8_lossy(&output.stderr).contains("did not report its version"));
    fixture.select_tools("0.63.2", &second_cli, "0.1.5", &fixture.0.join("missing"));
    let output = fixture.invoke(fallback, None);
    assert!(!output.status.success());
    assert!(output.stdout.is_empty());
    assert!(
        String::from_utf8_lossy(&output.stderr)
            .contains("Selected Yog Script analyzer version is missing")
    );
    let outdated = fixture.program("old");
    fixture.select_tools("0.63.2", &second_cli, "0.1.3", &outdated);
    let output = fixture.invoke(fallback, None);
    assert!(!output.status.success());
    assert!(String::from_utf8_lossy(&output.stderr).contains("does not meet >=0.1.4"));

    let old_cli = fixture.named_program("old", "yog");
    fixture.select_tools("0.63.0", &old_cli, "0.1.5", &second);
    let output = fixture.invoke(fallback, None);
    assert!(!output.status.success());
    assert!(String::from_utf8_lossy(&output.stderr).contains("does not meet >=0.63.1"));
    fixture.select_tools("0.63.2", &second_cli, "0.1.5", &second);
    assert_eq!(
        fixture.invoke(fallback, Some(b"frame\n")).stdout,
        b"two frame\n"
    );
}

#[test]
fn the_next_minor_toolchain_uses_the_same_supervised_lsp_entrypoint() {
    let fixture = Fixture::new();
    let old = fixture.program("one");
    let old_cli = fixture.named_program("one", "yog");
    let next = fixture.program("next");
    let next_cli = fixture.named_program("next", "yog");
    let future = fixture.program("future");
    let future_cli = fixture.named_program("future", "yog");
    let fallback = old.parent().unwrap();
    fixture.select_tools("0.63.1", &old_cli, "0.1.4", &old);
    assert_eq!(
        fixture.invoke(fallback, Some(b"frame\n")).stdout,
        b"one frame\n"
    );
    fixture.select_tools("0.64.0", &next_cli, "0.2.0", &next);
    let response = fixture.invoke(fallback, Some(b"frame\n"));
    assert!(response.status.success());
    assert_eq!(response.stdout, b"next frame\n");
    fixture.select_tools("0.64.0", &next_cli, "0.3.0", &future);
    let response = fixture.invoke(fallback, None);
    assert!(!response.status.success());
    assert!(String::from_utf8_lossy(&response.stderr).contains("does not meet >=0.1.4"));
    fixture.select_tools("0.65.0", &future_cli, "0.2.0", &next);
    let response = fixture.invoke(fallback, None);
    assert!(!response.status.success());
    assert!(String::from_utf8_lossy(&response.stderr).contains("does not meet >=0.63.1"));
    fixture.select_tools("0.63.1", &old_cli, "0.1.4", &old);
    assert_eq!(
        fixture.invoke(fallback, Some(b"frame\n")).stdout,
        b"one frame\n"
    );
}

#[test]
fn an_unpinned_lsp_uses_the_cli_sibling_and_never_a_direct_analyzer_route() {
    let fixture = Fixture::new();
    let first = fixture.program("one");
    let _cli = fixture.named_program("one", "yog");
    let fallback = first.parent().unwrap();
    assert_eq!(
        fixture.invoke(fallback, Some(b"frame\n")).stdout,
        b"one frame\n"
    );
    let output = fixture
        .command_for(fallback, "yog-script-analyzer")
        .stderr(Stdio::piped())
        .output()
        .unwrap();
    assert!(!output.status.success());
    assert!(String::from_utf8_lossy(&output.stderr).contains("Unknown IDLE profile tool"));
}

#[test]
fn taplo_uses_the_installer_binding_instead_of_the_desktop_path() {
    let fixture = Fixture::new();
    let desktop = fixture.named_program("one", "taplo");
    let managed = fixture.named_program("two", "taplo");
    let invoke = |input: Option<&[u8]>| {
        let mut child = fixture
            .command_for(desktop.parent().unwrap(), "taplo")
            .args(["lsp", "stdio"])
            .stderr(Stdio::piped())
            .spawn()
            .unwrap();
        let mut stdin = child.stdin.take().unwrap();
        if let Some(input) = input {
            stdin.write_all(input).unwrap();
        }
        drop(stdin);
        child.wait_with_output().unwrap()
    };
    fixture.select_component("taplo", "0.10.0", &managed);
    assert_eq!(invoke(Some(b"frame\n")).stdout, b"two frame\n");
    fixture.select_component("taplo", "0.10.0", &fixture.0.join("missing"));
    let output = invoke(None);
    assert!(!output.status.success());
    assert!(String::from_utf8_lossy(&output.stderr).contains("Selected Taplo version is missing"));
    fixture.select_component("taplo", "0.10.0", &desktop);
    assert_eq!(invoke(Some(b"frame\n")).stdout, b"one frame\n");
}

fn write_lsp_message(output: &mut impl Write, message: &Value) {
    let body = serde_json::to_vec(message).unwrap();
    write!(output, "Content-Length: {}\r\n\r\n", body.len()).unwrap();
    output.write_all(&body).unwrap();
    output.flush().unwrap();
}

fn read_lsp_response(input: &mut impl BufRead, id: u64) -> Value {
    loop {
        let mut size = None;
        loop {
            let mut line = String::new();
            assert!(
                input.read_line(&mut line).unwrap() > 0,
                "LSP exited before response {id}"
            );
            if line == "\r\n" {
                break;
            }
            if let Some(length) = line.strip_prefix("Content-Length:") {
                size = Some(length.trim().parse::<usize>().unwrap());
            }
        }
        let mut body = vec![0; size.expect("LSP frame lacks Content-Length")];
        input.read_exact(&mut body).unwrap();
        let message: Value = serde_json::from_slice(&body).unwrap();
        if let Some(response_id) = message["id"].as_u64() {
            assert_eq!(response_id, id, "{message}");
            assert!(message.get("error").is_none(), "{message}");
            return message["result"].clone();
        }
    }
}

#[test]
fn response_reader_skips_notifications_without_consuming_the_next_reply() {
    let mut frames = Vec::new();
    for message in [
        json!({"jsonrpc":"2.0","method":"window/logMessage","params":{"message":"ready"}}),
        json!({"jsonrpc":"2.0","id":2,"result":{"data":[1,2,3]}}),
        json!({"jsonrpc":"2.0","id":3,"result":null}),
    ] {
        write_lsp_message(&mut frames, &message);
    }
    let mut stream = frames.as_slice();
    assert_eq!(read_lsp_response(&mut stream, 2)["data"], json!([1, 2, 3]));
    assert!(read_lsp_response(&mut stream, 3).is_null());
    assert!(stream.is_empty());
}

#[test]
#[should_panic(expected = "LSP exited before response 2")]
fn response_reader_reports_the_missing_id_at_eof() {
    read_lsp_response(&mut &b""[..], 2);
}

/// Read the identity of the actual CI binary; a pinned test version would
/// silently exercise the wrong SDK after the reviewed toolchain is updated.
fn executable_version(path: &Path, program: &str) -> String {
    let output = Command::new(path).arg("--version").output().unwrap();
    assert!(output.status.success());
    let banner = std::str::from_utf8(&output.stdout).unwrap().trim_end();
    let version = banner
        .strip_prefix(program)
        .and_then(|s| s.strip_prefix(' '))
        .unwrap();
    let parts: Vec<_> = version.split('.').collect();
    assert_eq!(parts.len(), 3);
    assert!(
        parts
            .iter()
            .all(|part| part.parse::<u32>().is_ok_and(|v| v.to_string() == *part))
    );
    version.into()
}

#[test]
#[ignore = "requires actual CLI, workers and analyzer supplied by CI"]
fn selected_analyzer_exchanges_real_lsp_frames() {
    let analyzer = std::fs::canonicalize(
        std::env::var_os("YOG_SCRIPT_ANALYZER").expect("YOG_SCRIPT_ANALYZER is required"),
    )
    .unwrap();
    let fixture = Fixture::new();
    let project = fixture.0.join("project");
    std::fs::create_dir(&project).unwrap();
    let file = project.join("Probe.ys");
    let source = "public class Probe {\n    public i32 Read(i32 value) => value + 1;\n}\n";
    std::fs::write(&file, source).unwrap();
    let uri = tauri::Url::from_file_path(&file).unwrap().to_string();
    let cli = analyzer.with_file_name(format!("yog{}", std::env::consts::EXE_SUFFIX));
    assert!(cli.is_file());
    let cli_version = executable_version(&cli, "yog");
    let analyzer_version = executable_version(&analyzer, "yog-script-analyzer");
    fixture.select_tools(&cli_version, &cli, &analyzer_version, &analyzer);
    // The global profile contains a newer stand-in analyzer; the project's
    // SDK must use the exact real analyzer and shared independent workers.
    use yog_home::{
        Home,
        components::{Components, Installed},
    };
    let home = Home::at(fixture.0.clone());
    let alternate = fixture.program("future");
    let alternate_version = executable_version(&alternate, "yog-script-analyzer");
    assert_ne!(alternate_version, analyzer_version);
    let rust_bin = std::env::split_paths(&std::env::var_os("PATH").unwrap())
        .find(|dir| {
            ["rustup", "rustc", "cargo"].iter().all(|tool| {
                dir.join(format!("{tool}{}", std::env::consts::EXE_SUFFIX))
                    .is_file()
            })
        })
        .expect("Rustup proxy directory");
    let sibling = |name| analyzer.with_file_name(format!("{name}{}", std::env::consts::EXE_SUFFIX));
    let generator = sibling("yog-script-generator");
    let compiler = sibling("yog-script-compiler");
    let generator_version = executable_version(&generator, "yog-script-generator");
    let compiler_version = executable_version(&compiler, "yog-script-compiler");
    let sdk_dir = home.component_dir("yog.sdk.toolchain", "1.0.0");
    std::fs::create_dir_all(&sdk_dir).unwrap();
    let mut inventory = Components::default();
    for (id, version, path) in [
        ("yog.cli", cli_version.as_str(), cli.clone()),
        (
            "yog.script.analyzer",
            analyzer_version.as_str(),
            analyzer.clone(),
        ),
        ("yog.script.analyzer", alternate_version.as_str(), alternate),
        (
            "yog.script.generator",
            generator_version.as_str(),
            generator,
        ),
        ("yog.script.compiler", compiler_version.as_str(), compiler),
        ("rust.toolchain", "1.100.0", rust_bin),
        ("yog.sdk.toolchain", "1.0.0", sdk_dir.clone()),
    ] {
        inventory.put(Installed {
            id: id.into(),
            version: version.into(),
            path: if id == "yog.sdk.toolchain" {
                path
            } else {
                path.canonicalize().unwrap()
            },
        });
    }
    inventory.write(&home.components_file()).unwrap();
    let receipt = std::fs::read_to_string(home.root().join(yog_home::profile::FILE)).unwrap();
    let original = format!("'yog.script.analyzer' = ['{analyzer_version}']");
    let sdk_pins = format!(
        "'yog.script.analyzer' = ['{analyzer_version}', '{alternate_version}']\n'yog.script.generator' = ['{generator_version}']\n'yog.script.compiler' = ['{compiler_version}']\n'rust.toolchain' = ['1.100.0']\n'yog.sdk.toolchain' = ['1.0.0']"
    );
    assert!(receipt.contains(&original));
    std::fs::write(
        home.root().join(yog_home::profile::FILE),
        receipt.replace(&original, &sdk_pins),
    )
    .unwrap();
    std::fs::write(sdk_dir.join("sdk.toml"), format!("schema = 1\nversion = '1.0.0'\nprotocol = 1\n[components]\n'yog.cli' = '{cli_version}'\n'yog.script.analyzer' = '{analyzer_version}'\n'yog.script.generator' = '{generator_version}'\n'yog.script.compiler' = '{compiler_version}'\n'rust.toolchain' = '1.100.0'\n")).unwrap();
    std::fs::write(
        project.join("yog.toml"),
        "[mod]\nid = 'probe'\n[sdk]\nversion = '1.0.0'\n",
    )
    .unwrap();

    // Exercise the absolute, profile-selected CLI through IDLE's native
    // child entrypoint before attempting LSP. No global cargo tools are on
    // this child's PATH. This also pins the worker protocol seen by IDLE.
    let output = fixture
        .command_for(&fixture.0, "yog")
        .args(["tools", "sdk", "--json"])
        .current_dir(&project)
        .stderr(Stdio::piped())
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    let report: Value = serde_json::from_slice(&output.stdout).unwrap();
    assert_eq!(report["protocol"], 1);
    for (id, version) in [
        ("yog.cli", cli_version.as_str()),
        ("yog.script.analyzer", analyzer_version.as_str()),
        ("yog.script.generator", generator_version.as_str()),
        ("yog.script.compiler", compiler_version.as_str()),
    ] {
        assert_eq!(report["components"][id], version);
    }
    assert_eq!(report["components"]["rust.toolchain"], "1.100.0");

    struct Stop<'a> {
        cli: &'a Path,
        home: &'a Path,
    }
    impl Drop for Stop<'_> {
        fn drop(&mut self) {
            let _ = Command::new(self.cli)
                .args(["services", "stop-all"])
                .env(yog_ids::env::HOME, self.home)
                .env(yog_home::profile::PRODUCT_ENV, product())
                .output();
        }
    }
    let _stop = Stop {
        cli: &cli,
        home: &fixture.0,
    };
    // No suitable executable on PATH: the selected absolute analyzer must run.
    let requests = [
        json!({"jsonrpc":"2.0","id":1,"method":"initialize","params":{"capabilities":{}}}),
        json!({"jsonrpc":"2.0","method":"initialized","params":{}}),
        json!({"jsonrpc":"2.0","method":"textDocument/didOpen","params":{"textDocument":{
            "uri":uri,"languageId":"yog-script","version":1,"text":source
        }}}),
        json!({"jsonrpc":"2.0","id":2,"method":"textDocument/semanticTokens/full","params":{
            "textDocument":{"uri":uri}
        }}),
        json!({"jsonrpc":"2.0","id":3,"method":"textDocument/foldingRange","params":{
            "textDocument":{"uri":uri}
        }}),
        json!({"jsonrpc":"2.0","id":4,"method":"shutdown","params":null}),
        json!({"jsonrpc":"2.0","method":"exit","params":null}),
    ];
    let mut child = fixture
        .command(&fixture.0)
        .current_dir(&project)
        .stderr(Stdio::inherit())
        .spawn()
        .unwrap();
    let mut stdin = child.stdin.take().unwrap();
    let mut stdout = BufReader::new(child.stdout.take().unwrap());
    let mut replies = std::collections::BTreeMap::new();
    // The analyzer uses an asynchronous worker: keep the transport open and
    // wait for each result before shutdown can cancel outstanding requests.
    for request in &requests {
        write_lsp_message(&mut stdin, request);
        if let Some(id) = request["id"].as_u64() {
            replies.insert(id, read_lsp_response(&mut stdout, id));
        }
    }
    drop(stdin);
    assert!(child.wait().unwrap().success());
    let response = |id| &replies[&id];
    assert_eq!(response(1)["serverInfo"]["version"], analyzer_version);
    assert_eq!(response(1)["capabilities"]["typeHierarchyProvider"], true);
    assert!(!response(2)["data"].as_array().unwrap().is_empty());
    assert!(!response(3).as_array().unwrap().is_empty());
    assert!(response(4).is_null());
}
