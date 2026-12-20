# 更新日志

## 尚未发布

### 新增

- 为 `.ys` 文件添加 Yog Script 语法高亮，类、不同配色的枚举类型和枚举变体、嵌套类型、方法、属性和宏使用当前编辑器主题的配色。
- 使用新版 Yog CLI 时，编辑器根据分析器解析的项目符号进行跨文件语义高亮，包括未保存代码中的枚举变体。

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

[2.6.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.6.0
[2.5.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.5.0
[releases]: https://github.com/F000NKKK/Yog-IDLE/releases
