# 更新日志

## 尚未发布

- 悬停在 Yog Script 声明上可查看由解析器读取的 `///` Markdown 文档。各重载声明显示自己的文档；已解析的局部引用也可显示对应声明的文档。

- 在 Yog Script 中，对已解析的局部绑定按 F12 或 Shift 加单击可跳转到当前文件中的声明。需要能返回声明范围的 Yog CLI，不会猜测重载或跨文件目标。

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

[2.6.2]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.6.2
[2.6.1]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.6.1
[2.6.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.6.0
[2.5.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.5.0
[releases]: https://github.com/F000NKKK/Yog-IDLE/releases
