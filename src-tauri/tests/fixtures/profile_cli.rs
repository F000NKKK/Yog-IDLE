//! Native stand-in for an installed CLI, used only by the profile dispatch test.

fn main() {
    let path = std::env::current_exe().expect("fixture executable path");
    let marker = path
        .parent()
        .and_then(std::path::Path::file_name)
        .and_then(|s| s.to_str())
        .expect("fixture product directory");
    let version = match marker {
        "one" => "0.60.0",
        "two" => "0.60.1",
        _ => panic!("unexpected fixture directory"),
    };
    let args: Vec<_> = std::env::args().skip(1).collect();
    if args == ["--version"] {
        println!("yog {version}");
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
    println!("{marker} {} {}", args.join(" "), line.trim_end());
}
