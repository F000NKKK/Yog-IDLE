# 参与 Yog IDLE 开发

Yog IDLE 是面向 Yog 模组的集成开发环境。欢迎报告问题、提出建议、修订文档或贡献代码。

## 报告缺陷

请[新建 GitHub Issue](https://github.com/F000NKKK/Yog-IDLE/issues/new/choose)，并说明：

- 你执行了哪些操作、预期结果是什么，以及实际发生了什么；
- 你的操作系统、Minecraft 版本和加载器（Fabric、NeoForge 或 Forge）；
- 如有日志或截图，请一并附上。

请先搜索已有 Issue，避免重复报告。不要在公开 Issue 中报告漏洞，请参阅[安全政策](../../SECURITY.md)。

## 提出功能建议

在编写大量代码之前，请先开一个 Issue 说明你想解决的问题，以便提前商定实现方案。

## 提交修改

1. 派生仓库，并基于 `master` 创建分支。
2. 完成修改，适当补充测试。
3. 检查构建和测试：

   ```bash
   npm ci
   npm run build
   npm test
   cargo fmt --manifest-path src-tauri/Cargo.toml --all --check
   cargo test --manifest-path src-tauri/Cargo.toml --locked
   npm run tauri dev
   ```

4. 提交 Pull Request，说明改了什么、为什么改。

请先按 [README 中的源码目录结构](../../README.zh-CN.md#从源码构建)准备工作区。
IDLE 通过相对路径加载 Substrate 依赖。面板停靠、编辑器和控件等通用 IDE 组件应放在
Substrate-Platform 中，Yog 专用功能留在本仓库。界面文本使用英文源键，并在对应的
`src/locales/ru.*.ts` 和 `src/locales/zh.*.ts` 文件中添加俄语和简体中文翻译。
请保留占位符原样，不要重复定义 Substrate 已提供的键。

## macOS 打包

自动 CI 和发布任务在 Linux 上使用固定的 Zig/SDK 镜像交叉编译两种
macOS 架构。发行版提供通用 `.app.tar.gz` 压缩包（最低部署目标：Intel 10.13，
Apple Silicon 11.0）。打包程序保留各渠道的标识符、图标、可执行文件、
版本和调试器权限，验证资源哈希以及两个 Mach-O 切片的 ad-hoc 签名。
交叉打包不生成 DMG，不进行 Developer ID 公证，也无法在 Linux 上运行
macOS 应用。

如需原生测试，请手动运行 **macOS native diagnostics** 工作流；
该工作流不会发布。可选填 CI 运行 ID，以便在 Mac 上验证实际由 Linux 构建的压缩包。安装了 Xcode Command Line Tools 的 Mac 也可以
使用 Tauri 原生打包工具：

```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm ci
npm run tauri build -- --target universal-apple-darwin --bundles app,dmg
```

构建 Nightly 时，通过 `--config` 指定生成的配置文件
（参见[说明](../../CONTRIBUTING.md#nightly-packaging)）。
可使用 `codesign --verify --deep --strict` 在 macOS 上验证应用签名。
本地构建和诊断构件不会自动发布。

## 代码风格

- 与周围代码保持一致，包括命名、惯用写法和注释密度。
- 使用 `cargo fmt` 格式化 Rust 代码，TypeScript 则遵循现有格式。
- 提交说明遵循 [Conventional Commits](https://www.conventionalcommits.org/)：
  `feat(scope): …`、`fix(scope): …`、`docs: …`、`build(deps): …`、`chore: …`。
- 项目仍在积极开发中：新 API 会替换过时的 API，而不是与之并存。

## 许可与行为准则

参与及许可条款请参阅[英文原文](../../CONTRIBUTING.md#license)。
所有参与者都应遵守[行为准则](../../CODE_OF_CONDUCT.md)。
