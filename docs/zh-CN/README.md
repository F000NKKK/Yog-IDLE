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

## 自动补全和文档

按 **Ctrl+空格** 打开建议，按 **Tab** 接受。将鼠标悬停在符号或字段上可查看文档。
建议窗口关闭时，Tab 插入缩进。分析器能够定位定义时，按 **F12** 或 **Shift+单击** 可跳转。

代码搜索（Ctrl+T）使用工作区语言服务器的标准 `workspace/symbol` 搜索声明，包括未保存的缓冲区。文件和文本搜索不依赖语言服务器。

每个 IDLE 发行版在 `yog-release.json` 中发布必需组件及受支持的可选组件版本。Yog Installer 为该发行版选择兼容版本，而不是提供所有全局可用工具。

当 `yog.toml` 显式指定 `[sdk] version` 时，语言服务器通过 `yog tools sdk --json` 读取项目 SDK，并使用其确切的分析器和 Rust 版本。缺失或不兼容的 SDK 不会被其他版本替代。 在已打开的项目中保存不同的 SDK 版本会重启语言服务器，并重新连接已打开的文档。修改清单中的其他设置不会触发重启。

- **Rust (.rs)：**安装 `rust-analyzer`（例如运行 `rustup component add --toolchain 1.100.0 rust-analyzer rust-src`），打开项目；IDLE 会在首次打开 Rust 文件时自动启动服务器。服务器返回的 rustdoc 注释显示在悬停提示和补全详情中。 对于根目录含有 `yog.toml` 的项目，内置目录会运行 `yog generate workspace --json`（CLI 0.63.x–0.64.x），并将生成的 Cargo 清单传给 rust-analyzer；普通 Cargo 项目不受影响。
- **YAML (.yaml, .yml)：**将 [`yaml-language-server`](https://github.com/redhat-developer/yaml-language-server) 加入 PATH（例如运行 `npm install -g yaml-language-server`），，然后打开 YAML 文件。可在文件首行写入 `# yaml-language-server: $schema=./schema.json` 来指定本地架构。补全和悬停文档由服务器提供；仅打开可信项目，或者在工具菜单中禁用不可信工作区的语言服务器。
- **TOML（.toml，包括 Cargo.toml）：**Yog Installer 的开发工作负载包含 Taplo 语言服务器组件（Taplo CLI 0.10.0 或更高版本）。独立安装编辑器时，请安装支持语言服务器的 Taplo，并将其可执行文件加入 PATH。Taplo 根据架构提供补全和文档。可在文件顶部通过 `#:schema ./cargo.schema.json` 指定本地架构。
- **Yog Script (.ys)：**独立的 `yog-script-analyzer`（0.1.4–0.2.x）通过 Yog Installer 安装，提供补全、语义高亮、定义跳转及来自 `///` 注释的文档。IDLE 通过所选 CLI 的 `yog services lsp` 私有本地通道连接独立监管的分析器。
- **JSON：**补全使用当前文件内容和编辑器可用的架构。已知的 JSON Schema 版本可离线使用；不会下载未知的 `$schema` 地址。架构可以提供字段说明和示例。
- **XML：**不使用语言服务器时，仍会提供结束标签和标准属性。将 [LemMinX 原生程序](https://github.com/redhat-developer/vscode-xml#lemminx-binary) 以 `lemminx` 为程序名加入 PATH，，即可分析 `.xml` 和 `.xsd`。XML 文件可使用 `xsi:noNamespaceSchemaLocation="./schema.xsd"` 引用本地架构。IDLE 禁用了 LemMinX 的外部架构下载。两种 `.yui` 源码视图仍使用 Yog UI 自有词汇表和本地化说明。

语言服务器进程意外退出后会自动重启，重试间隔逐步增加，并将原因记录在输出窗口。所有打开的文件（包括未保存的编辑）都会重新同步。可通过 **工具 → 关闭语言服务器** 禁用当前工作区的语言服务器。

其他格式保留各自的语法高亮；上下文建议和文档需要语言提供程序。所有语言共用同一个编辑器界面。

右键单击项目根节点并选择 **代码清理**，即可预览整个项目源代码中的格式化和服务器支持的导入整理更改。Rust 不会在服务器未提供相应操作时删除导入。自动格式化仅限输入 `}` 时闭合的代码块；字符串、注释和其他输入不会触发。

## 界面和预览语言

在 **工具 → 选项 → 国际设置 → 语言** 中可选择英语、俄语或简体中文，也可跟随系统。更改会立即生效并保存，同时应用到 Substrate 提供的面板。

切换 IDE 语言不会翻译项目数据、Minecraft 资源或命令输出。要翻译模组显示的文本，请使用[语言资源变体](yres.md#where-they-go)。更改 IDE 语言后，界面预览会刷新；两个中文变体同时存在时，简体中文优先使用 `zh_cn`。

## 版本与开发

- [变更日志](CHANGELOG.md)。
- [从源码构建](../../README.zh-CN.md#从源码构建)及[参与开发](CONTRIBUTING.md)。
- 内部设计文档：[项目资源管理器](design/project-explorer.md)、[减少 IDE 中的样板代码](design/ide-boilerplate-reduction.md)。这些文档包含提案和比较，不是已支持功能的清单。

## 导览截图

截图使用 Yog IDLE 2.6.0 的实际界面，三种语言下的窗口大小和缩放相同。编辑器场景读取 Yog-Modlist、Yog-VLSI 或 HexMod-Yog 的公开示例文件，并使用固定版本的 Yog CLI。界面运行于 Chromium，通过本地桥接读取文件并调用 CLI；这些截图不代表原生安装程序或实际的调试会话。示例文本由模组自身的资源决定，以前的真实断点截图仍可作为历史记录查看。

某些从格式架构生成的属性标签和构建模式名称仍可能显示英文。
