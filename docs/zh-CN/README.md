# Yog IDLE 文档

[English](../README.md) · [Русский](../ru/README.md) · 简体中文

第一次使用 Yog IDLE？请先阅读[仓库的快速开始](../../README.zh-CN.md#快速开始)。下面是 IDE 支持编辑的文件格式。各指南提供可直接复制的示例和对应的 Yog CLI 命令。

| 指南 | 内容 |
| --- | --- |
| [界面（.yui）](yui.md) | 布局、控件、样式、界面设计器及生成的 Rust 代码 |
| [视图模型界面](mvvm.md) | 用 `yog-kit` 编写绑定、命令、列表和 Rust 后台代码 |
| [资源（.yres）](yres.md) | 文本、语言变体、资源文件和类型化访问器 |
| [方块与物品](blocks-items.md) | 模型、纹理、方块状态和物品属性 |
| [指南书（.ybook）](books.md) | 分类、条目、页面及指南书设计器 |

## 界面和预览语言

在 **工具 → 选项 → 国际设置 → 语言** 中可选择英语、俄语或简体中文，也可跟随系统。更改会立即生效并保存，同时应用到 Substrate 提供的面板。

切换 IDE 语言不会翻译项目数据、Minecraft 资源或命令输出。要翻译模组显示的文本，请使用[语言资源变体](yres.md#where-they-go)。更改 IDE 语言后，界面预览会刷新；两个中文变体同时存在时，简体中文优先使用 `zh_cn`。

## 版本与开发

- [变更日志](CHANGELOG.md)与 [Yog IDLE 2.6.0 版本说明](releases/2.6.0.md)。
- [从源码构建](../../README.zh-CN.md#从源码构建)及[参与开发](CONTRIBUTING.md)。
- 内部设计文档：[项目资源管理器](design/project-explorer.md)、[减少 IDE 中的样板代码](design/ide-boilerplate-reduction.md)。这些文档包含提案和比较，不是已支持功能的清单。

## 导览截图

新截图使用 Yog IDLE 2.6.0 的实际界面，三种语言下的窗口大小和缩放相同。编辑器场景读取 Yog-Modlist、Yog-VLSI 或 HexMod-Yog 的公开示例文件，并使用固定版本的 Yog CLI。界面运行于 Chromium，通过本地桥接读取文件并调用 CLI；这些截图不代表原生安装程序或实际的调试会话。示例文本由模组自身的资源决定，以前的真实断点截图仍可作为历史记录查看。

此版本中，某些从格式架构生成的属性标签和构建模式名称仍可能显示英文。
