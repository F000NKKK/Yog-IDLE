<div align="center">

<a id="top"></a>

<img src="src-tauri/icons/128x128.png" alt="Yog IDLE" width="96">

# Yog IDLE

**The IDE for Yog Minecraft mods — design, build, run, debug and hot-reload in one place**

[![Release](https://img.shields.io/github/v/release/F000NKKK/Yog-IDLE?label=download)](https://github.com/F000NKKK/Yog-IDLE/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/F000NKKK/Yog-IDLE/total)](https://github.com/F000NKKK/Yog-IDLE/releases)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Commercial license](https://img.shields.io/badge/commercial-available-blueviolet.svg)](COMMERCIAL-LICENSE.md)
![Platforms](https://img.shields.io/badge/platforms-Linux%20%7C%20Windows%20%7C%20macOS-informational)

**English** · [Русский](README.ru.md) · [简体中文](README.zh-CN.md)

[Download](#-download) · [Tour](#-a-tour) · [Quick start](#quick-start) · [Documentation](docs/README.md) · [Building from source](#-building-from-source) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md)

</div>

---

Yog IDLE is a desktop IDE for [Yog Minecraft mods](https://github.com/F000NKKK/Yog-Mod-Loader).
Open a project, edit its screens and assets, then build, run and debug it from
the same window. Project Explorer, Properties, Toolbox, Output and Terminal
are built around the mod you're working on.

English, Russian and Simplified Chinese are supported. The editor uses language servers for semantic highlighting, inline type hints and reference navigation.

<p align="center"><img src="docs/images/screen-designer.png" alt="The screen designer with Yog-Modlist's mod list" width="900"></p>

## 📦 Download

Start with [Yog Installer](https://github.com/F000NKKK/Yog-Installer/releases/latest)
to set up IDLE and the mod development tools: Yog CLI, Rust, the required JDKs
and the loader SDK. The Yog toolchain normally lives in `~/.yog`.

You can also get the desktop packages from [Yog IDLE releases](https://github.com/F000NKKK/Yog-IDLE/releases/latest)
when the builds are available. Choose the package for your operating system:
Windows (.exe or .msi), Linux (.deb, .rpm or AppImage), or macOS (universal .app.tar.gz for Intel and Apple Silicon).
On macOS, extract the archive and open the application. This is an ad-hoc-signed
application, not a Developer ID-notarized disk image.
If you installed IDLE directly, use **Tools → Check Components…** to see
what's missing and **Tools → Yog Installer…** to set it up.

## 🧭 A tour

### Screens

Screens and components are written in a XAML-like markup. The designer shows
the markup and the canvas side by side and keeps them in sync: drag a button
and the markup changes, edit the markup and the canvas redraws. Everything is
drawn with Minecraft's own font and textures from your game, including
styles, themes, lists and your own components. The preview mode lets you
click buttons, scroll lists and type into text boxes as in the game.

<p align="center"><img src="docs/images/screen-preview.png" alt="The Yog-Modlist screen in interactive preview mode" width="900"></p>

### Blocks and items

A 3D model editor made for Minecraft: orbit, pan and zoom the model, move and
resize its elements with pixel snapping, edit UVs, block states and how the
item is held. Every property of a block — hardness, tool, light, sound,
drops — is in the property grid on the right.

<p align="center"><img src="docs/images/block-editor.png" alt="A netherite ALU block of Yog-VLSI in the 3D editor with its properties" width="900"></p>

Press **P** to paint right on the model or on the flat texture, with a pencil,
fill, line, rectangle, mirror and a palette. Sprite items get layers and can
be turned into a 3D model in one click. Resource-pack and Blockbench models
can be imported.

<p align="center"><img src="docs/images/paint-mode.png" alt="Paint mode on a chip item: the texture and the 3D item side by side" width="900"></p>

### Recipes

Crafting recipes are edited on a crafting table: drop items into the slots,
set the result and its count. Shaped, shapeless and furnace recipes have their
own views; any other kind, including kinds your mod defines, opens as text.

<p align="center"><img src="docs/images/recipe-editor.png" alt="The recipe editor: a shaped recipe for the iron ALU" width="900"></p>

### Guide books

The guide book designer draws the book with the renderer the game uses. Click
it like a player would — categories, entries, page arrows — and the outline on
the left follows. Add and reorder categories, entries and pages, edit them in
the property grid, and switch the language to read every translation.

<p align="center"><img src="docs/images/book-designer.png" alt="The book designer with HexMod's Hex Notebook" width="900"></p>

### Models, animations and entities

`.ymodel` skeletons, `.yanim` animations and a mod's entities have their own
editors: pose the bones, key the timeline, and see the entity as the game
draws it (yog-body).

<p align="center"><img src="docs/images/model-editor.png" alt="Editing the Altiora model from HexMod-Yog" width="900"></p>

### Sounds, particles and video

- **Sounds**: a small DAW for `.ysound` — variants, waveforms, a mixer and
  montage, played as the game plays them.
- **Particles**: `.yparticle` look, behaviour and rendering with a live preview.
- **Video**: `.yvideo` with a montage designer — clips, picture lanes and a
  player — for screens, the world, cutscenes and entities.
- **Textures**: pictures in any format, edited and written as the game takes them.

<p align="center"><img src="docs/images/sound-editor.png" alt="HexMod-Yog sound editor with the waveform for a casting sound" width="900"></p>

<p align="center"><img src="docs/images/particle-editor.png" alt="The HexMod-Yog particle preview" width="900"></p>

### Terrain

Declarative terrain (yog-worldgen) — noise, layers, caves and ores — is
previewed as the game generates it, while its table is edited.

<p align="center"><img src="docs/images/terrain-preview.png" alt="Terrain preview of the upstream hills example: top-down map and cross-section" width="900"></p>

### Texts, translations and data tables

Resources are a table of names and values: texts, colors, numbers, images and
sounds. **All Languages** puts every translation in its own column and marks
the missing ones. Saving generates typed accessors for the mod's code.

<p align="center"><img src="docs/images/yres-editor.png" alt="The resource table with Yog-VLSI's texts" width="900"></p>

Data tables — tiers, costs, any list of records a mod declares — open in the
code editor; a mod gets typed access to their rows.

<p align="center"><img src="docs/images/ydef-table.png" alt="Yog-VLSI's tier table" width="900"></p>

### Build, run and debug

- **Build** packages the mod for the configured targets.
- **Run** starts Minecraft with your mod on Fabric, NeoForge or Forge, in
  Release or Debug.
- **Hot reload** rebuilds the mod and swaps it (and, if asked, its
  resources) into the running game over the game's control channel.
- The **debugger** stops at breakpoints in the mod's Rust code while the game
  runs: step, call stack, locals, watch expressions and values on hover.
- Yog-aware editors use the Yog CLI (`yog serve`) for format validation
  and generated code.

[Archived debugger screenshot (earlier interface)](docs/images/debugger.png).

### And the rest of an IDE

Code editors with Markdown preview, Git (changes, branches, diffs, push and
pull), code search by file and symbol, find and replace in files, integrated
terminals and project settings. Yog Installer manages the installed toolchain.
Use `~/.yog/local.toml` for machine-specific overrides such as a local loader
checkout.

<p align="center"><img src="docs/images/code-search.png" alt="Code Search with the Files filter selected" width="900"></p>

<p align="center"><img src="docs/images/appearance-settings.png" alt="Appearance settings" width="900"></p>

## Quick start

1. Install IDLE and the mod development tools with **Yog Installer**.
2. Open **File → Open Folder → Browse…** and select a mod folder containing
   `yog.toml`. [Yog-Modlist](https://github.com/F000NKKK/Yog-Modlist) is a small
   example. Open a `.yui` file to try the Screen Designer.
3. Pick one of the installed loader and Minecraft targets in the toolbar,
   then press the run button. If the toolbar has no targets, install a loader
   SDK using **Tools → Yog Installer…**.

Read the [documentation](docs/README.md) for format guides, examples and the
difference between the editor language and a mod's translations.

## Interface language

Choose **Tools → Options → International Settings → Language** to switch between English,
Russian and Simplified Chinese, or follow the system language. Changes apply immediately,
including to shared Substrate panels. Project content and external tool output are not translated.

<p align="center"><img src="docs/images/language-settings.png" alt="Interface language settings" width="900"></p>

## 🛠 Building from source

IDLE uses [Tauri](https://tauri.app/), Node.js 22 and Rust 1.100. Set up
[Tauri's platform prerequisites](https://v2.tauri.app/start/prerequisites/), then use
the same checkout layout and dependency revisions as [CI](.github/workflows/ci.yml).

Run the following from the directory that should contain `yog/`, `Substrate-Platform/`
and `Substrate-Data/`:

Rust crates are resolved from crates.io; the Substrate UI, Substrate Data TypeScript port and Yog Script syntax package remain source dependencies.

The five pinned mod samples are required in strict test mode; CI checks each editor against the published CLI.

The text document outline uses the shared Substrate UI, follows the caret and supports name/signature filtering. The visual designer keeps its widget tree. Substrate UI and Rust crates now use the published Substrate Platform 0.7.0 release.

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
npm run tauri dev      # run with hot module reload
npm run tauri build    # make the installers
```

## 🤝 Contributing

Bug reports, ideas and pull requests are welcome — see
[CONTRIBUTING.md](CONTRIBUTING.md). Security issues go privately, as described in
[SECURITY.md](SECURITY.md).

## 📄 License

Free under the [AGPL-3.0](LICENSE). A [commercial license](COMMERCIAL-LICENSE.md)
is available for closed-source use, free below $1,000 a month of net profit.

<div align="center">

Part of the [Yog](https://github.com/F000NKKK/Yog-Mod-Loader) project · [Back to top](#top)

</div>
