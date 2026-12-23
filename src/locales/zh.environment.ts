import { registerTranslations, ZH } from "substrate-platform-ui";

/** Yog's tools and components (Tools > Yog Installer, Options > Environment) in Simplified Chinese. */
registerTranslations(ZH, {
  "Check Components...": "检查组件…",
  "Yog Installer...": "Yog Installer…",
  "Yog needs components that aren't installed: {names}. Tools > Yog Installer... sets them up.": "缺少 Yog 所需的组件：{names}。请通过“工具 > Yog Installer…”安装。",
  "Yog Mod Loader SDK": "Yog Mod Loader SDK",
  "… moves the color into resources/Colors.yres and refers to it.": "…将颜色移入 resources/Colors.yres 并改用引用。",
  // Environment window
  Failed: "失败",
  Install: "安装",
  Update: "更新",
  "Everything Yog needs to build and run mods is installed.": "构建和运行 Yog 模组所需的组件均已安装。",
  JDKs: "JDK",
  // Components (names and descriptions come from the backend in English)
  "Rust toolchain": "Rust 工具链",
  "Required Rust version": "所需 Rust 版本",
  "Yog CLI version": "Yog CLI 版本",
  "Yog CLI toolchain": "Yog CLI 工具链",
  "Installed Rust compiler": "已安装的 Rust 编译器",
  "Rust language server (rust-analyzer)": "Rust 语言服务器 (rust-analyzer)",
  "Yog Script language server (yog-script-analyzer)": "Yog Script 语言服务器 (yog-script-analyzer)",
  "Compatible Yog Script language server": "兼容的 Yog Script 语言服务器",
  "Incompatible version": "版本不兼容",
  "Rust standard library sources (rust-src)": "Rust 标准库源码 (rust-src)",
  "Rust sources installed": "已安装 Rust 源码",
  "Compatible Yog CLI": "兼容的 Yog CLI",
  "Not installed": "未安装",
  "Yog CLI": "Yog CLI",
  "yog build / run / publish — the Yog mod build tool (crates.io: yog-cli).": "yog build / run / publish：Yog 模组构建工具（crates.io：yog-cli）。",
  "Rust (rustup)": "Rust (rustup)",
  "rustup, cargo and rustc — installs into ~/.cargo, no administrator rights needed.": "rustup、cargo 和 rustc 将安装到 ~/.cargo，无需管理员权限。",
  "The Rust version the yog crates are built with — mods must use the same one.": "用于构建 Yog crate 的 Rust 版本；模组必须使用相同版本。",
  "Platform targets": "目标平台",
  "The Rust targets a .yog bundles natives for (Linux, Windows, macOS).": ".yog 包含原生库的 Rust 目标平台（Linux、Windows、macOS）。",
  "Links the Linux, Windows and macOS natives from one machine (uses zig).": "使用 zig 在一台设备上链接 Linux、Windows 和 macOS 的原生库。",
  "The cross-linker cargo-zigbuild drives — installed into Yog IDLE's tools folder.": "cargo-zigbuild 使用的交叉链接器，安装到 Yog IDLE 的工具目录。",
  "Fetches and updates the Yog Mod Loader checkout.": "获取并更新 Yog Mod Loader 的源码副本。",
  "Yog Mod Loader": "Yog Mod Loader",
  "The loader's Gradle dev instances (Fabric, NeoForge, Forge) run targets launch — Gradle downloads Minecraft on the first run.":
    "运行目标启动的加载器 Gradle 开发实例（Fabric、NeoForge、Forge）。Gradle 会在首次运行时下载 Minecraft。",
  // Options > Environment
  Java: "Java",
  "Local yog-api crate": "本地 yog-api crate",
  "Builds every mod against this yog-api (YOG_API_PATH) instead of crates.io — needed for hot reload of a locally built loader.":
    "构建所有模组时，用此 yog-api（YOG_API_PATH）替代 crates.io 中的版本。对本地构建的加载器执行热重载时需要此设置。",
  "Build for this platform only ({platform}) — faster, but the .yog won't run elsewhere": "仅为此平台（{platform}）构建：速度更快，但 .yog 无法在其他平台运行。",
  "Build for this platform only ({platform})": "仅为此平台（{platform}）构建",
});
