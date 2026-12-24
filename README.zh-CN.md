<div align="center">

<a id="top"></a>

<img src="src-tauri/icons/128x128.png" alt="Yog IDLE 图标" width="96">

# Yog IDLE

**面向 Yog Minecraft 模组的 IDE：在同一个窗口中设计、构建、运行、调试和热重载。**

[![发行版](https://img.shields.io/github/v/release/F000NKKK/Yog-IDLE?label=release)](https://github.com/F000NKKK/Yog-IDLE/releases/latest)
[![下载量](https://img.shields.io/github/downloads/F000NKKK/Yog-IDLE/total)](https://github.com/F000NKKK/Yog-IDLE/releases)
[![AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)

[English](README.md) · [Русский](README.ru.md) · **简体中文**

[下载](#下载) · [功能导览](#功能导览) · [快速开始](#快速开始) · [文档](docs/zh-CN/README.md) · [从源码构建](#从源码构建) · [更新日志](docs/zh-CN/CHANGELOG.md)

</div>

Yog IDLE 是 [Yog Minecraft 模组](https://github.com/F000NKKK/Yog-Mod-Loader)的桌面开发环境。打开模组后，可以在同一窗口编辑界面和资源，并构建、运行和调试项目。项目资源管理器、属性、工具箱、输出和终端围绕当前模组组织。

支持英语、俄语和简体中文。编辑器通过语言服务器提供语义高亮、内联类型提示和引用导航。

<p align="center"><img src="docs/images/screen-designer-zh-CN.png" alt="Yog-Modlist 模组列表的界面设计器" width="900"></p>

## 下载

推荐使用 [Yog Installer](https://github.com/F000NKKK/Yog-Installer/releases/latest) 安装 IDLE 和模组开发工具，包括 Yog CLI、Rust、所需 JDK 与加载器 SDK。工具链通常位于 `~/.yog`。

也可以在 [Yog IDLE 发行版](https://github.com/F000NKKK/Yog-IDLE/releases/latest)中选择 Windows、Linux 或 macOS 的安装包。macOS 使用同时兼容 Intel 和 Apple Silicon 的 `.app.tar.gz` 压缩包；解压后打开应用。应用采用 ad-hoc 签名，不包含 Developer ID 签名或公证。直接安装后，可通过 **工具 → 检查组件…** 查看缺少的工具，再用 **工具 → Yog Installer…** 安装。

## 功能导览

### 界面设计

界面和组件采用类似 XAML 的标记语言。设计器同步显示标记和画布：拖动控件时更新标记，编辑标记时重绘画布。配置游戏资源后，可预览 Minecraft 的字体和纹理，以及样式、主题、列表和自定义组件。在预览模式下可点击按钮、滚动列表并在文本框中输入内容。

<p align="center"><img src="docs/images/screen-preview-zh-CN.png" alt="Yog-Modlist 的交互式界面预览" width="900"></p>

### 方块与物品

在 3D 编辑器中旋转、平移和缩放模型，按像素吸附移动与调整元素，编辑 UV、方块状态和手持显示。右侧的属性网格用于调整硬度、工具、亮度、声音和掉落物等属性。

<p align="center"><img src="docs/images/block-editor-zh-CN.png" alt="Yog-VLSI 下界合金 ALU 的方块编辑器" width="900"></p>

按 **P** 可直接在模型或平面纹理上绘制，工具包括铅笔、填充、直线、矩形、镜像和调色板。物品精灵支持图层，也可以转换成 3D 模型。可导入资源包和 Blockbench 模型。

<p align="center"><img src="docs/images/paint-mode-zh-CN.png" alt="Yog-VLSI 芯片的纹理绘制模式" width="900"></p>

### 配方

将物品拖入制作台格子，再设置产物及其数量。有序、无序和熔炉配方拥有专门的视图。其他类型，包括模组定义的配方，可以在文本编辑器中打开。

<p align="center"><img src="docs/images/recipe-editor-zh-CN.png" alt="Yog-VLSI 铁制 ALU 的有序配方" width="900"></p>

### 指南书

指南书设计器使用游戏的书本渲染器。可以像玩家一样浏览类别、条目和页面，大纲会跟随当前选择。可添加、重排并编辑类别、条目和页面，也可以切换语言查看译文。

<p align="center"><img src="docs/images/book-designer-zh-CN.png" alt="HexMod-Yog 的 Hex Notebook 指南书设计器" width="900"></p>

### 模型、动画和实体

`.ymodel` 骨骼、`.yanim` 动画和模组实体各有专门的编辑器。可调整骨骼姿势、在时间轴上设置关键帧，并使用 yog-body 查看实体。

<p align="center"><img src="docs/images/model-editor-zh-CN.png" alt="编辑 HexMod-Yog 的 Altiora 模型" width="900"></p>

### 声音、粒子、视频与纹理

- **声音**：编辑 `.ysound` 的变体、波形、混音及片段。
- **粒子**：编辑 `.yparticle` 的外观、行为和渲染，并查看实时预览。
- **视频**：在 `.yvideo` 剪辑编辑器中组织片段、图像轨道和播放，适用于界面、世界、过场和实体。
- **纹理**：查看并编辑游戏读取的图像资源。

<p align="center"><img src="docs/images/sound-editor-zh-CN.png" alt="HexMod-Yog 施法音效的波形编辑界面" width="900"></p>

<p align="center"><img src="docs/images/particle-editor-zh-CN.png" alt="HexMod-Yog 的粒子预览" width="900"></p>

### 地形

编辑 yog-worldgen 的声明式地形配置，包括噪声、地层、洞穴和矿石，并查看预览。

<p align="center"><img src="docs/images/terrain-preview-zh-CN.png" alt="Yog-Mod-Loader 示例 hills 的地形预览：俯视图和剖面" width="900"></p>

### 文本、翻译与数据表

资源表按名称列出文本、颜色、数字、图像和声音。**所有语言**将译文并列显示，并标出缺失项。保存资源可为模组代码生成带类型的访问器。

<p align="center"><img src="docs/images/yres-editor-zh-CN.png" alt="Yog-VLSI 的资源表" width="900"></p>

等级、成本等数据表可在代码编辑器中修改；模组可按类型读取各行。

<p align="center"><img src="docs/images/ydef-table-zh-CN.png" alt="Yog-VLSI 的等级数据表" width="900"></p>

### 构建、运行与调试

- **构建**：为配置的目标打包模组。
- **运行**：使用 Fabric、NeoForge 或 Forge，在 Release 或 Debug 模式下启动 Minecraft。
- **热重载**：重新构建模组，并可通过游戏控制通道替换模组及所选资源。
- **调试器**：游戏运行时在模组的 Rust 源码中设置断点、单步执行、查看调用栈、局部变量和监视表达式。
- 支持 Yog 格式的编辑器使用 `yog serve` 进行校验和代码生成。

[早期版本的调试器截图（存档）](docs/images/debugger.png)。

### 其他 IDE 工具

提供带 Markdown 预览的代码编辑器、Git 更改与差异、分支、拉取和推送、按文件或符号搜索、跨文件查找和替换、终端及项目设置。由 Yog Installer 管理已安装的工具链。特定机器的设置，例如本地加载器源码路径，请写入 `~/.yog/local.toml`。

<p align="center"><img src="docs/images/code-search-zh-CN.png" alt="代码搜索：已选择文件筛选项" width="900"></p>

<p align="center"><img src="docs/images/appearance-settings-zh-CN.png" alt="外观设置" width="900"></p>

## 快速开始

1. 用 **Yog Installer** 安装 IDLE 和模组开发工具。
2. 打开 **文件 → 打开文件夹 → 浏览…**，选择带 `yog.toml` 的目录。可从 [Yog-Modlist](https://github.com/F000NKKK/Yog-Modlist) 入手，打开 `.yui` 文件试用界面设计器。
3. 在工具栏选择已安装的 Minecraft 与加载器目标，再点击运行。没有可选目标时，先通过 **工具 → Yog Installer…** 安装加载器 SDK。

[文档索引](docs/zh-CN/README.md)中有格式说明和示例。

## 界面语言

打开 **工具 → 选项 → 国际设置 → 语言**，选择英语、俄语、简体中文或系统语言。设置即时生效，包括共享的 Substrate 面板。项目自身的内容和外部工具的输出不会随 IDE 语言自动翻译。

<p align="center"><img src="docs/images/language-settings-zh-CN.png" alt="界面语言设置" width="900"></p>

## 从源码构建

需要 Node.js 22、Rust 1.100 和 [Tauri 平台依赖](https://v2.tauri.app/start/prerequisites/)。请使用与 [CI](.github/workflows/ci.yml) 相同的目录布局与修订版本。以下命令从要保存 `yog/`、`Substrate-Platform/` 和 `Substrate-Data/` 的目录运行。

Rust crate 通过 crates.io 获取；Substrate UI、Substrate Data TypeScript 移植及 Yog Script 语法包仍使用源码依赖。

严格测试模式需要这五个固定版本的模组示例；CI 使用已发布的 CLI 检查各编辑器。

文本文档大纲使用共享 Substrate UI，跟随光标并支持名称与签名筛选。可视化设计器仍保留控件树。 固定的 Substrate UI 和 Rust crate 对应已发布的 Substrate Platform 0.7.0。

```bash
git clone https://github.com/F000NKKK/Substrate-Platform.git
git -C Substrate-Platform checkout --detach 611acc667a6f09bb166d1f881d9b7427242d659d
git clone https://github.com/F000NKKK/Substrate-Data.git
git -C Substrate-Data checkout --detach 908920c087c15b0ac1ed5efc9d89cdfb296bffb8
mkdir -p yog
git clone https://github.com/F000NKKK/Yog-Mod-Loader.git yog/Yog-Mod-Loader
git -C yog/Yog-Mod-Loader checkout --detach 04216298364de0eae75db6bb63706890d3ed5068
git clone https://github.com/F000NKKK/Yog-IDLE.git yog/Yog-IDLE
git clone --filter=blob:none --no-checkout https://github.com/F000NKKK/HexMod-Yog.git yog/HexMod-Yog
git -C yog/HexMod-Yog sparse-checkout set --no-cone /resources/particle/conjure_particle.yparticle /resources/sound/abacus.ysound
git -C yog/HexMod-Yog checkout --detach af16405119d0816b4e5a4047cf872510d2ba28c3
git clone --filter=blob:none --no-checkout https://github.com/F000NKKK/Yog-VLSI.git yog/Yog-VLSI
git -C yog/Yog-VLSI sparse-checkout set --no-cone /resources/block/alu_side_diamond.ytexture /content/cost.ydef /content/tier.ydef
git -C yog/Yog-VLSI checkout --detach ce919ffa883c52313a6151bd1b356e7ac1549122

npm ci --prefix Substrate-Platform/ui
cargo +1.100.0 install --locked --path yog/Yog-Mod-Loader/rust/crates/yog-cli
cargo +1.100.0 install --locked --path yog/Yog-Mod-Loader/rust/crates/yog-script-analyzer
cd yog/Yog-IDLE
npm ci
YOG_REQUIRE_CLI=1 YOG_SCRIPT_ANALYZER="$(command -v yog-script-analyzer)" npm test
cargo fmt --manifest-path src-tauri/Cargo.toml --all --check
npm run tauri dev      # 启动开发环境（热更新）
npm run tauri build    # 构建安装包
```

## 参与和许可证

欢迎提交错误报告和建议，见 [贡献指南](docs/zh-CN/CONTRIBUTING.md)。安全问题请按 [安全政策](SECURITY.md)私下报告。

按 [AGPL-3.0](LICENSE) 分发；闭源用途另见[商业许可证](COMMERCIAL-LICENSE.md)。

<div align="center">

[Yog](https://github.com/F000NKKK/Yog-Mod-Loader) 项目的一部分 · [返回顶部](#top)

</div>
