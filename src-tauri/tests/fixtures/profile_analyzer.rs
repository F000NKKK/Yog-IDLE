//! Native stand-in for installed language servers, used only by the profile dispatch test.

fn main() {
    let path = std::env::current_exe().expect("fixture executable path");
    let marker = path
        .parent()
        .and_then(std::path::Path::file_name)
        .and_then(|s| s.to_str())
        .expect("fixture product directory");
    let program = path.file_stem().and_then(|name| name.to_str()).unwrap();
    let version = match marker {
        "one" => "0.1.4",
        "two" => "0.1.5",
        "next" => "0.2.0",
        "future" => "0.3.0",
        "old" => "0.1.3",
        _ => panic!("unexpected fixture directory"),
    };
    let args: Vec<_> = std::env::args().skip(1).collect();
    if args == ["--version"] {
        match program {
            "taplo" => println!("taplo 0.10.0"),
            "yog" => println!("yog {}", match marker {
                "one" => "0.63.1", "two" => "0.63.2", "next" => "0.64.0", "future" => "0.65.0", "old" => "0.63.0",
                _ => panic!("unexpected fixture directory"),
            }),
            "yog-script-analyzer" => println!("yog-script-analyzer {version}"),
            _ => panic!("unexpected fixture program"),
        }
        return;
    }
    if program == "taplo" && args == ["lsp", "--help"] {
        println!("Language server help");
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
    match program {
        "taplo" => assert_eq!(args, ["lsp", "stdio"]),
        "yog" => assert_eq!(args, ["services", "lsp"]),
        _ => panic!("IDLE must not launch the analyzer directly"),
    }
    println!("{marker} {}", line.trim_end());
}
