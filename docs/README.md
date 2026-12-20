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

- [Changelog](../CHANGELOG.md) and [Yog IDLE 2.6.0 notes](releases/2.6.0.md)
- [Build from source](../README.md#-building-from-source) and [contribute](../CONTRIBUTING.md)
- Internal design material: [Project Explorer](design/project-explorer.md),
  [IDE boilerplate reduction](design/ide-boilerplate-reduction.md). Design notes
  include proposals and comparisons; they are not a list of supported features.

## Tour screenshots

Current tour captures use the Yog IDLE 2.6.0 interface at the same viewport and zoom in all three languages. Editor scenes use public Yog-Modlist, Yog-VLSI or HexMod-Yog files and the pinned Yog CLI. The captures show the current interface running in Chromium with a local file/CLI bridge; they do not prove a native installer or live debugger session. Labels from example mods follow their own resource files. The older live debugger capture is linked as an archive.

Some schema-generated property labels and build mode names still appear in English in this release.
