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

## 代码风格

- 与周围代码保持一致，包括命名、惯用写法和注释密度。
- 使用 `cargo fmt` 格式化 Rust 代码，TypeScript 则遵循现有格式。
- 提交说明遵循 [Conventional Commits](https://www.conventionalcommits.org/)：
  `feat(scope): …`、`fix(scope): …`、`docs: …`、`build(deps): …`、`chore: …`。
- 项目仍在积极开发中：新 API 会替换过时的 API，而不是与之并存。

## 许可与行为准则

参与及许可条款请参阅[英文原文](../../CONTRIBUTING.md#license)。
所有参与者都应遵守[行为准则](../../CODE_OF_CONDUCT.md)。
