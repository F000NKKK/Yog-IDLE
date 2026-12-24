//! Native stand-in for installed language servers, used only by the profile dispatch test.

fn main() {
    let path = std::env::current_exe().expect("fixture executable path");
    let marker = path
        .parent()
        .and_then(std::path::Path::file_name)
        .and_then(|s| s.to_str())
        .expect("fixture product directory");
    let taplo = path.file_stem().and_then(|name| name.to_str()) == Some("taplo");
    let version = match marker {
        "one" => "0.1.0",
        "two" => "0.1.1",
        "old" => "0.0.9",
        _ => panic!("unexpected fixture directory"),
    };
    let args: Vec<_> = std::env::args().skip(1).collect();
    if args == ["--version"] {
        if taplo {
            println!("taplo 0.10.0");
        } else {
            println!("yog-script-analyzer {version}");
        }
        return;
    }
    let mut line = String::new();
    std::io::stdin()
        .read_line(&mut line)
        .expect("fixture input");
    if line.trim_end() == "fail" {
        eprintln!("{marker} failure");
        std::process::exit(7);
    }
    if taplo {
        assert_eq!(args, ["lsp", "stdio"]);
    } else {
        assert!(args.is_empty(), "standalone analyzer takes no subcommand");
    }
    println!("{marker} {}", line.trim_end());
}
