# 更新日志

## [2.12.8]

- 更新 Loader 集成至 beta.31。

[发行说明](releases/2.12.8.md).

## [2.12.7]

- 更新 Loader 集成至 beta.29。

[发行说明](releases/2.12.7.md)。

## [2.12.4]

- 更新 Loader beta.20 集成及共享 SDK 符号目录。
- CI 必须验证真实 VLSI 纹理编辑。

[发行说明](releases/2.12.4.md)。

## [2.12.3]

- 集成经过审核的 Loader 0.7.0-beta.17：CLI 和 Toolchain 0.64.4，Analyzer、Generator、Compiler 0.2.4。
- 编辑器协议保留纹理的类型化引用。CLI 桥接回归测试打开真实项目纹理并验证预览，不修改源文件。
- 依赖声明通过共享 SDK 契约生成。继续支持 Cargo 安装、项目 SDK 选择，以及 Stable/Nightly 的独立设置与图标。

[发行说明](releases/2.12.3.md).

## [2.12.2]

- 更新 Yog Loader 0.7.0-beta.16 SDK 集成：CLI 0.64.3，Analyzer、Generator 和 Compiler 0.2.3。
- Rust 依赖自动提供支持的 Yog Script 类型化声明。编辑器与生成器使用相同的已验证项目缓存，保留 SDK 选择。
- 统一 Linux 窗口与桌面标识，使 Stable 和 Nightly 使用各自的图标。资源编辑器使用支持安全拖动的共享浮层。
- 保留 Cargo 工具安装方式和 Stable/Nightly 独立设置。

[发行说明](releases/2.12.2.md).

## [2.12.1]

- 将内置 Yog Script 语法和工具链集成更新至 Loader 0.7.0-beta.14 源码。构建和编辑器验收使用 CLI 0.64.1 以及独立的 Analyzer、Generator 和 Compiler 0.2.1。
- 将 Rust 后端的主目录、数据和调试器依赖更新至兼容且已发布的 SDK 版本：yog-home 0.12.3、yog-data 0.15.1、yog-debugger 0.21.0 和 yog-symbols 0.14.2。
- 配置和原生软件包测试根据实际可执行文件报告的精确版本建立绑定，而非写死一个测试工具链。协议 1 的 SDK 兼容区间保持不变：CLI 0.63.1–0.64.x 和工作器 0.1.x–0.2.x（受最低版本限制）。无需强制升级 SDK。
- Stable 和 Nightly 仍可独立安装，具有不同的应用标识和图标。保留 2.12.0 中的设置、项目 SDK 选择和生成代码查看功能。两种安装包基于同一经过审核的源码构建。

[发行说明](releases/2.12.1.md).

## [2.12.0]

- **本机设置：** IDLE 会初始化缺失的 `~/.yog/local.toml`，不会覆盖现有文件。可在项目属性的调试页面打开并保存该文件，也可通过 **工具 → 选项 → 构建** 设置 Loader SDK 路径、JDK 主目录和游戏启动环境变量。修改会保留无关配置和注释；错误将显示可读信息，而非 `[object Object]`。
- **项目 SDK 选择：** 当 `yog.toml` 指定 `[sdk] version` 时，IDE 使用已安装 SDK 中的精确分析器和 Rust 工具链版本。保存新的 SDK 版本后，工作区语言服务器重新连接并恢复打开的文档。缺少组件或版本不兼容时会明确报告，不会静默替换。
- **生成的代码：** 项目资源管理器在对应 Yog Script 源文件下显示现有的编译器输入文件 `.g.rs` 和 `.g.java`。这些文件只读，不会启动独立的语言服务器会话。
- **工具兼容性：** Yog CLI >= 0.63.1, < 0.65.0；Yog Script Analyzer >= 0.1.4, < 0.3.0；Generator 和 Compiler >= 0.1.1, < 0.3.0；Rust >= 1.100.0。已安装 SDK 选择精确兼容的组件版本，包括 CLI 0.63.3。允许使用相同工作器协议 1 的 CLI 0.64.x 和工作器 0.2.x，不要求升级。Taplo 0.10.0+ 和 rustfmt 仍包含在开发工作负载中。支持 Loader beta.12 SDK；编译 Java 时请配置 Loader SDK 和完整 JDK。
- **原生安装包：** Stable 保持独立应用标识，可与 Nightly 同时安装。Windows 使用 Windows 原生运行器，Linux 使用 Linux 运行器，macOS 通用安装包通过交叉编译构建并在发布前验证。请参阅[从源码构建说明](../../README.zh-CN.md)。

[发行说明](releases/2.12.0.md).

## [2.11.0]

[发行说明](releases/2.11.0.md).

## [2.10.0]

- Yog Script 语言功能由独立的 `yog-script-analyzer` 可执行文件提供，并按产品配置检查选定版本和工具恢复状态。CLI 继续负责项目准备和构建。
- 项目资源管理器中的 **代码清理** 可格式化受支持的源文件，并仅删除语言服务器确认可以移除的导入。Yog Script 支持此操作；Rust 只格式化，不猜测未使用的导入。应用前提供分组、语法高亮的更改预览，并保留未保存的编辑内容。
- 自动格式化仅在输入匹配的右花括号时触发，不修改其他代码块，也不会在字符串或注释中触发。仍可手动格式化文档。
- 输入时的代码补全会同步未保存的项目文档并拒绝过期的服务器响应。
- 发布包要求 Yog CLI >= 0.61.0、Yog Script Analyzer >= 0.1.0 和 Rust >= 1.100.0。旧版 Stable/Nightly 保留兼容的 CLI 要求。

[发行说明](releases/2.10.0.md)。

## [2.9.0]

- Stable 和 Nightly 可独立安装，拥有独立的应用标识、设置及各自的开发工具配置。
- 使用选定的 Yog CLI、Rust ABI 工具链、rust-analyzer 和开发组件，而不静默回退到不兼容版本。安装的工具发生变化时刷新配置及语言服务器。
- Substrate Platform 0.7.0：根据 Rust 和 Yog Script 语言服务器的能力，提供共享编辑器菜单、快速操作、转到实现、层次结构、格式化、重构预览、结构化折叠和自动补全。
- 语义高亮区分泛型参数、特性和宏；语言智能由语言服务器提供。
- 发布包附带由仓库维护的 Installer 目录和兼容性描述（Yog CLI >= 0.60.0，Rust >= 1.100.0）。

[发行说明](releases/2.9.0.md)。

## [2.8.0]

- 通过 Yog CLI 0.59.0 为 Yog 项目的 rust-analyzer 准备 Cargo 项目图。
- 自动启动已打开工作区的语言服务器，按有上限的退避间隔重启故障服务器并恢复未保存的编辑缓冲区。
- 使用所需 Rust 工具链启动 rust-analyzer，检测实际 Yog CLI 版本和不兼容组件。
- 编辑器和设计器采用 Substrate Platform 0.5.2 的共享主题上下文菜单、下拉列表、数字和颜色控件。
- 可停靠的工作区重命名预览，并通过 LSP 工作区编辑和原子移动处理文件重命名。

[发行说明](releases/2.8.0.md)。

## [2.7.0]

### 语言智能

- 使用 Substrate 的统一 LSP 集成支持 Yog Script、Rust 和受支持的结构化格式。仅在受信任的工作区启用语言服务器；Rust 需要 `rust-analyzer`，YAML 需要 `yaml-language-server`，TOML 需要 Taplo，XML/XSD 支持 LemMinX。JSON 和 Yog UI 标记也可使用可用的架构建议。
- 语义高亮、自动补全、签名帮助、诊断、Markdown 文档、转到定义、查找所有引用和 CodeLens 引用计数。功能取决于服务器能力。
- 显示语言服务器提供的内联类型和参数名称提示；语义颜色由共享呈现层统一处理。Yog Script CLI 分析未保存的编辑，并支持重载签名。

### 构建和验证

- Substrate Platform 0.5.1、已发布的 Yog SDK crate、Rust 1.100.0 以及用于编辑器检查的 Yog CLI 0.58.1。
- 原生调试使用 beta.6 SDK 中的 `yog-symbols` 0.14.1 和 `yog-debugger` 0.20.1。
- CI 必须运行真实模组内容的测试，不再静默跳过。

详见 [2.7.0 发布说明](releases/2.7.0.md)。

## [2.6.2]

- Rust 源代码：可在“工具”菜单中为当前受信任的工作区启用分析。PATH 上有 `rust-analyzer` 时，可使用自动补全、悬停 Markdown 文档，以及 F12 或 Shift 加单击跳转到定义。编辑器不会安装语言服务器，也不会启用 Cargo check、构建脚本或过程宏。

- 在源代码编辑器中，Tab 插入缩进（默认四个空格），Shift+Tab 减少缩进，先按 Escape 再按 Tab 仍可将焦点移出编辑器。

详见 [2.6.2 发布说明](releases/2.6.2.md)。

## [2.6.1]

### 新增

- 为 `.ys` 文件添加 Yog Script 高亮，区分类、枚举类型、枚举变体、方法、属性和变量。
- 当 Yog CLI 支持语义标记时，IDLE 会解析整个项目中的符号，包括尚未保存的代码。旧版 CLI 仍可使用语法高亮。
- 在深色主题中，字段和属性显示为白色，变量、参数及实例名称显示为浅蓝色。浅色主题使用更深的颜色以保持对比度。

### 构建

- 桌面版改用 Rust 1.100.0；持续集成和发布构建固定到同一 Loader 源码版本。

详见 [2.6.1 发布说明](releases/2.6.1.md)。

## [2.6.0]

### 新增

- IDLE 及其 Substrate 面板可即时切换英语、俄语和简体中文，无需重启。
- 添加翻译目录一致性和占位符测试，并在 Linux CI 中检查 Rust 目标及基准测试能否构建。

### 修复

- 发布配置通知使用与对应翻译条目一致的键。
- 切换语言时刷新界面预览。简体中文优先使用 `zh_cn`。
- 文件内查找和 Git 基准测试可在 Substrate 0.4.1 上编译，JSON 数据结构保持不变。
- 前端测试在缺少 CLI 时直接报告错误，不再等待超时。

### 依赖

- 更新至 Substrate Platform 0.4.1；CI 和发布工作流固定使用确切的依赖修订版本。
- Serde 1.0.230 替代从注册表撤回的 1.0.229 系列。

更多详情请参阅 [2.6.0 发布说明](releases/2.6.0.md)。

## [2.5.0] 及更早版本

请参阅 [GitHub 发布归档][releases]。

[2.7.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.7.0
[2.6.2]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.6.2
[2.6.1]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.6.1
[2.6.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.6.0
[2.5.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.5.0
[releases]: https://github.com/F000NKKK/Yog-IDLE/releases
[2.9.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.9.0
[2.10.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.10.0
