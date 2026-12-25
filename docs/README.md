# Yog IDLE documentation

[English](README.md) · [Русский](ru/README.md) · [简体中文](zh-CN/README.md)

New to Yog IDLE? Start with the [repository quick start](../README.md#quick-start).
This index describes the formats you can edit in the IDE; the guides include
copyable examples and the corresponding Yog CLI commands.

| Guide | What it covers |
| --- | --- |
| [Screens (.yui)](yui.md) | Layout, controls, styling, the Screen Designer and generated Rust code |
| [View-model screens](mvvm.md) | Bindings, commands, lists and Rust code-behind with `yog-kit` |
| [Resources (.yres)](yres.md) | Texts, localized variants, file assets and typed resource accessors |
| [Blocks and items](blocks-items.md) | Models, textures, block states and item properties |
| [Guide books (.ybook)](books.md) | Categories, entries, pages and the book designer |

## Completion and documentation

Press **Ctrl+Space** to open suggestions, **Tab** to accept, or hover over a
symbol or field to see its documentation. With no popup, Tab indents the code.
Use **F12** or **Shift-click** when the analyzer supplies a definition.

Code Search (Ctrl+T) uses standard `workspace/symbol` from the workspace's language servers for declarations, including their unsaved buffers. File and text modes are independent of language servers.

Each IDLE release publishes its own mandatory and supported optional component versions in `yog-release.json`. Yog Installer selects compatible versions for that release instead of offering every globally available tool.

For an explicit `[sdk] version` in `yog.toml`, the language-server launcher asks `yog tools sdk --json` for the installed project SDK and uses its exact analyzer and Rust compiler. A missing or incompatible SDK is reported instead of falling back. Saving a different SDK version in an open project restarts its language servers and reattaches open documents. Editing unrelated manifest settings does not restart them.

- **Rust (.rs):** install `rust-analyzer` (for example with `rustup component add --toolchain 1.100.0 rust-analyzer rust-src`), open the project; IDLE starts the server automatically when the first Rust file opens. Rustdoc comments appear on hover and in completion details when the server provides them. For a Yog project rooted at `yog.toml`, the bundled catalog runs `yog generate workspace --json` (CLI 0.63.x–0.64.x) and passes the generated Cargo manifest to rust-analyzer; ordinary Cargo projects are unchanged.
- **YAML (.yaml, .yml):** put [`yaml-language-server`](https://github.com/redhat-developer/yaml-language-server) on PATH (for example `npm install -g yaml-language-server`) and open a YAML file. A file can reference a schema with `# yaml-language-server: $schema=./schema.json`. Suggestions and hover use the server’s schema; open only projects you trust, or disable language servers in Tools for an untrusted workspace.
- **TOML (.toml, including Cargo.toml):** the Taplo language-server component (Taplo CLI 0.10.0 or newer) is included in Yog Installer's development workloads. If using a standalone editor, install Taplo with language-server support and make its executable available on PATH. Taplo serves suggestions and documentation from its schemas. To choose a local schema, add `#:schema ./cargo.schema.json` at the top of the file.
- **Yog Script (.ys):** the independent `yog-script-analyzer` (0.1.4–0.2.x), installed by Yog Installer, supplies symbols, documentation from `///` comments, completions and navigation. IDLE uses the selected Yog CLI’s `yog services lsp` transport to connect to the independently supervised analyzer through a private local channel.
- **JSON:** suggestions use the current document and any schema available to the editor. Known JSON Schema dialects work offline; unknown `$schema` URLs are not fetched. Schema fields can provide documentation and examples.
- **XML:** plain XML offers closing tags and standard attributes. With the native [LemMinX binary](https://github.com/redhat-developer/vscode-xml#lemminx-binary) named `lemminx` on PATH and language servers enabled by default, `.xml` and `.xsd` use the XML language server. XML files can reference a local XSD with `xsi:noNamespaceSchemaLocation="./schema.xsd"`; IDLE configures LemMinX not to download external schemas. Yog UI markup keeps its own vocabulary and localized documentation in both source views.

Language servers recover automatically after a process exits, with backoff and the reason recorded in Output. Open documents, including unsaved edits, are synchronized again. Use **Tools → Disable language servers** to opt out for the current workspace.

Other formats keep their own highlighting; full documentation and completion
need a language provider. All providers use the same editor UI.

Right-click the project root and choose **Code Cleanup** to review formatting and supported organize-imports edits across project sources. Rust formatting does not remove imports without an analyzer-supported action. Automatic formatting is limited to the block closed by a typed `}`; comments, strings and other typing do not trigger it.

## Interface and preview languages

**Tools → Options → International Settings → Language** changes the IDE to
English, Russian or Simplified Chinese, or follows your system setting. The
setting takes effect immediately and is saved. It also applies to the panels
provided by Substrate.

Changing the IDE language does not translate project data, Minecraft assets
or command output. Put the texts your mod displays into
[localized resource variants](yres.md#where-they-go). The screen preview
refreshes after a change of IDE language and prefers `zh_cn` for Simplified
Chinese when both Chinese variants are present.

## Releases and development

- [Changelog](../CHANGELOG.md)
- [Build from source](../README.md#-building-from-source) and [contribute](../CONTRIBUTING.md)
- Internal design material: [Project Explorer](design/project-explorer.md),
  [IDE boilerplate reduction](design/ide-boilerplate-reduction.md). Design notes
  include proposals and comparisons; they are not a list of supported features.

## Tour screenshots

The tour captures use the Yog IDLE 2.6.0 interface at the same viewport and zoom in all three languages. Editor scenes use public Yog-Modlist, Yog-VLSI or HexMod-Yog files and the pinned Yog CLI. The captures show the current interface running in Chromium with a local file/CLI bridge; they do not prove a native installer or live debugger session. Labels from example mods follow their own resource files. The older live debugger capture is linked as an archive.

Some schema-generated property labels and build mode names still appear in English depending on the project's schema.
