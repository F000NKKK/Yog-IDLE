//! Exercise the real child-mode entry point without opening an IDE window.
use std::io::Write;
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
        let path = self
            .0
            .join(marker)
            .join(format!("yog{}", std::env::consts::EXE_SUFFIX));
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let compiler = std::env::var_os("RUSTC").unwrap_or_else(|| "rustc".into());
        let source = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/profile_cli.rs");
        let output = Command::new(compiler)
            .arg("--edition=2024")
            .arg(source)
            .arg("-o")
            .arg(&path)
            .output()
            .expect("compile native CLI fixture");
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
        path
    }

    fn select(&self, version: &str, path: &Path) {
        let product = product();
        std::fs::write(self.0.join(yog_home::profile::FILE), format!(
            "[selections.'{product}'.versions]\n'yog.cli' = ['{version}']\n[[external.'{product}']]\nid = 'yog.cli'\nversion = '{version}'\npath = {:?}\n",
            path.to_string_lossy()
        )).unwrap();
    }

    fn invoke(&self, path: &Path, input: Option<&[u8]>) -> Output {
        let binary = std::env::var_os("YOG_IDLE_BINARY")
            .unwrap_or_else(|| env!("CARGO_BIN_EXE_yog-idle-tauri").into());
        let mut child = Command::new(binary)
            .args(["--yog-profile-tool", "yog", "lsp"])
            .env(yog_ids::env::HOME, &self.0)
            .env(yog_home::profile::PRODUCT_ENV, product())
            .env("PATH", path)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .unwrap();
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
    let fallback = first.parent().unwrap();
    fixture.select("0.60.0", &first);
    let output = fixture.invoke(fallback, Some(b"frame\n"));
    assert!(output.status.success());
    assert_eq!(output.stdout, b"one lsp frame\n");
    fixture.select("0.60.1", &second);
    let output = fixture.invoke(fallback, Some(b"frame\n"));
    assert!(output.status.success());
    assert_eq!(output.stdout, b"two lsp frame\n");
    let output = fixture.invoke(fallback, Some(b"fail\n"));
    assert_eq!(output.status.code(), Some(7));
    assert!(output.stdout.is_empty());
    assert_eq!(
        String::from_utf8_lossy(&output.stderr).trim(),
        "two failure"
    );
    fixture.select("0.60.2", &fixture.0.join("missing"));
    let output = fixture.invoke(fallback, None);
    assert!(!output.status.success());
    assert!(output.stdout.is_empty());
    assert!(
        String::from_utf8_lossy(&output.stderr).contains("Selected Yog CLI version is missing")
    );
}

fn framed_messages(messages: &[Value]) -> Vec<u8> {
    let mut buffer = Vec::new();
    for message in messages {
        let body = serde_json::to_vec(message).unwrap();
        write!(buffer, "Content-Length: {}\r\n\r\n", body.len()).unwrap();
        buffer.extend(body);
    }
    buffer
}

fn read_messages(mut buffer: &[u8]) -> Vec<Value> {
    let mut messages = Vec::new();
    while !buffer.is_empty() {
        let split = buffer.windows(4).position(|w| w == b"\r\n\r\n").unwrap();
        let header = std::str::from_utf8(&buffer[..split]).unwrap();
        let size: usize = header
            .lines()
            .find_map(|line| line.strip_prefix("Content-Length:"))
            .unwrap()
            .trim()
            .parse()
            .unwrap();
        buffer = &buffer[split + 4..];
        messages.push(serde_json::from_slice(&buffer[..size]).unwrap());
        buffer = &buffer[size..];
    }
    messages
}

#[test]
#[ignore = "requires an actual packaged Yog CLI, supplied as YOG_CLI by CI"]
fn selected_cli_exchanges_real_lsp_frames() {
    let cli =
        std::fs::canonicalize(std::env::var_os("YOG_CLI").expect("YOG_CLI is required")).unwrap();
    let fixture = Fixture::new();
    let file = fixture.0.join("Probe.ys");
    let source = "public class Probe {\n    public i32 Read(i32 value) => value + 1;\n}\n";
    std::fs::write(&file, source).unwrap();
    let uri = tauri::Url::from_file_path(&file).unwrap().to_string();
    fixture.select("0.60.0", &cli);
    // No suitable executable on PATH: the selected absolute CLI must run.
    let messages = framed_messages(&[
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
    ]);
    let output = fixture.invoke(&fixture.0, Some(&messages));
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    let replies = read_messages(&output.stdout);
    let response = |id| {
        let reply = replies.iter().find(|msg| msg["id"] == json!(id)).unwrap();
        assert!(reply.get("error").is_none(), "{reply}");
        &reply["result"]
    };
    assert_eq!(response(1)["serverInfo"]["version"], "0.60.0");
    assert_eq!(response(1)["capabilities"]["typeHierarchyProvider"], true);
    assert!(!response(2)["data"].as_array().unwrap().is_empty());
    assert!(!response(3).as_array().unwrap().is_empty());
    assert!(response(4).is_null());
}
