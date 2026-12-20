# Changelog

## Unreleased

- XML and XSD can use the installed LemMinX server for schema completion and documentation. The shared editor still offers its built-in XML suggestions if the server is absent or has no result. Yog UI markup continues to use its own schema.

- Added schema-backed TOML completion and hover with the installed Taplo CLI, through the same trusted-workspace language registry as Rust and YAML.

- Added completion and schema-backed hover for YAML through the installed `yaml-language-server`. The workspace's language-server switch now uses the same host registry for Rust and YAML; it is off until explicitly enabled.

- Shared language intelligence handles completion and documentation in Yog Script, Rust, JSON and XML. Rust completion also applies accompanying imports; JSON uses available schemas, and Yog UI markup adds its vocabulary in both source views. Plain XML offers closing tags and standard attributes.

- Yog Script declaration hovers now show Markdown from parsed `///` comments, including separate documentation for each overload declaration. Locally resolved references also show their declaration's docs when available.

- In Yog Script, use F12 or Shift-click on a resolved local binding to find its declaration in the same file. This needs a Yog CLI that supplies definition ranges; overloads and cross-file destinations are not guessed.

## [2.6.2]

- Rust source: enable analysis for the current trusted workspace under Tools. With `rust-analyzer` on PATH, IDLE offers completions, Markdown hover documentation, and go to definition (F12 or Shift-click). The editor does not install the server or enable Cargo check, build scripts, or proc macros.

- In source editors, Tab inserts the configured indentation (four spaces by default), Shift+Tab outdents, and Escape then Tab still moves focus out of the editor.

See the [2.6.2 release notes](docs/releases/2.6.2.md).

## [2.6.1]

### Added

- Yog Script highlighting for `.ys` files, including distinct classes, enum types, variants, methods, properties and variables.
- With a Yog CLI that provides semantic tokens, IDLE uses the analyzer’s resolved symbols across project files, including unsaved edits. Older CLIs retain syntax highlighting.
- On dark editor themes, properties and fields are white; variables, parameters and instance names are light blue. Light themes use darker equivalents for contrast.

### Build

- The desktop build now uses Rust 1.100.0 and pins the same Loader source revision in CI and release builds.

See the [2.6.1 release notes](docs/releases/2.6.1.md).

## [2.6.0]

### Added

- Live English, Russian and Simplified Chinese switching for IDLE and its Substrate panels.
- Catalog parity and placeholder tests, plus a Linux CI build check for Rust targets and benchmarks.

### Fixed

- Publish-profile notices now use the same keys as their translations.
- A language change refreshes the screen preview. Simplified Chinese prefers `zh_cn`.
- Find in Files and Git benchmarks compile against Substrate 0.4.1 while preserving their JSON payload shapes.
- The frontend test harness reports a missing CLI instead of waiting for a timeout.

### Dependencies

- Substrate Platform 0.4.1, with exact dependency revisions in CI and the release workflow.
- Serde 1.0.230 replaces the yanked 1.0.229 family.

See the [2.6.0 release notes](docs/releases/2.6.0.md) for user-facing details.

## [2.5.0] and earlier

See the [GitHub release archive][releases].

[2.6.2]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.6.2
[2.6.1]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.6.1
[2.6.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.6.0
[2.5.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.5.0
[releases]: https://github.com/F000NKKK/Yog-IDLE/releases
