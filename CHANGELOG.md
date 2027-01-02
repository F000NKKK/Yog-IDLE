# Changelog

## [2.12.8]

- Update the reviewed Loader integration to beta.31.

[Release notes](docs/releases/2.12.8.md).

## [2.12.7]

- Update the reviewed Loader integration to beta.29.

[Release notes](docs/releases/2.12.7.md).

## [2.12.6]

- Update the reviewed Loader integration to beta.23 with the shared value-struct semantics.

[Release notes](docs/releases/2.12.6.md).

## [2.12.5]

- Update the reviewed Loader integration to beta.21, avoid unnecessary semantic workspace loads during cleanup, and use the current document for hierarchy actions.

[Release notes](docs/releases/2.12.5.md).

## [2.12.4]

- Updated the reviewed Loader integration to beta.20 and unified SDK symbols.
- Made the actual VLSI texture-editor regression mandatory in CI.

[Release notes](docs/releases/2.12.4.md).

## [2.12.3]

- Reviewed Loader 0.7.0-beta.17 integration: CLI and Toolchain 0.64.4, Analyzer, Generator and Compiler 0.2.4.
- Typed texture references retain their correct kind through the editor protocol. The CLI bridge regression opens the actual project textures and checks the returned previews without modifying source files.
- Generated dependency declarations use the shared SDK contract. Existing Cargo installation, project SDK selection, separate Stable/Nightly settings and icons remain supported.

[Release notes](docs/releases/2.12.3.md).

## [2.12.2]

- Updated reviewed SDK integration for Yog Loader 0.7.0-beta.16: CLI 0.64.3 and Analyzer, Generator and Compiler 0.2.3.
- Native Rust export dependencies automatically expose supported typed Yog Script declarations through the shared generator; the editor uses the same verified project cache. Existing SDK selection remains intact.
- Align Linux window and desktop identities so Stable and Nightly use their own application icons. Adopt pointer-safe shared overlays for resource editors.
- Existing Cargo-based tool installations and independent Stable/Nightly settings remain supported.

[Release notes](docs/releases/2.12.2.md).

## [2.12.1]

- Refresh the embedded Yog Script grammar and reviewed toolchain integration to the Loader 0.7.0-beta.14 source. The build and editor acceptance checks use CLI 0.64.1 and the independent Analyzer, Generator and Compiler 0.2.1.
- Refresh the Rust backend's project-home, data and debugger dependencies to the compatible published SDK versions: yog-home 0.12.3, yog-data 0.15.1, yog-debugger 0.21.0 and yog-symbols 0.14.2.
- Profile and native packaging tests now bind the exact versions reported by the selected executables rather than hardcoding one test toolchain. The existing protocol-1 SDK window remains compatible with CLI 0.63.1–0.64.x and workers 0.1.x–0.2.x subject to the published minimum versions. An update to the latest SDK is not mandatory.
- Stable and Nightly remain independent installations, with distinct identities and icons. This update preserves configuration, project SDK selection and generated-code inspection from 2.12.0. Packages are built from the same reviewed source.

[Release notes](docs/releases/2.12.1.md).

## [2.12.0]

- **Machine-local settings:** IDLE initializes a missing `~/.yog/local.toml` without overwriting an existing file. Open and save it from the Debug properties page, or change the Loader SDK path, JDK homes and launch environment in **Tools → Options → Build**. Changes preserve unrelated configuration and comments; errors are readable rather than `[object Object]`.
- **Project SDK selection:** an explicit `[sdk] version` in `yog.toml` selects the exact installed analyzer and Rust toolchain. Saving a changed SDK version reconnects workspace language servers and restores open documents. An incompatible or missing component is reported rather than silently substituted.
- **Generated code:** the project explorer nests existing per-source `.g.rs` and `.g.java` compiler inputs under their Yog Script source. They are read-only and do not start an independent language-server session.
- **Tool compatibility:** the release requires Yog CLI >= 0.63.1, < 0.65.0; Yog Script Analyzer >= 0.1.4, < 0.3.0; Generator and Compiler >= 0.1.1, < 0.3.0; and Rust >= 1.100.0. The installed SDK selects the exact compatible component versions, including CLI 0.63.3. The next CLI 0.64.x and worker 0.2.x lines are admitted with the same worker protocol 1, without requiring an upgrade. Taplo 0.10.0+ and rustfmt remain in development workloads. Loader beta.12 remains a supported SDK; select the Loader SDK and a full JDK for Java compilation.
- **Native packages:** Stable retains its distinct identity alongside Nightly. Windows packages are built on native Windows runners, Linux on Linux, and the universal macOS bundle is cross-built and validated before publication. See the repository's [source build instructions](../../README.md#build-from-source) for local builds.

[Release notes](docs/releases/2.12.0.md).

## [2.11.0]

[Release notes](docs/releases/2.11.0.md).

## [2.10.0]

- Yog Script language intelligence runs through the independent `yog-script-analyzer` executable, with selected-version checking and repair detection per product profile. The CLI continues to prepare and build projects.
- Project Explorer **Code Cleanup** formats supported source files and removes only imports positively identified by the server's organize-imports action. Yog Script supports this action; Rust is formatted without guessing unused imports. Review grouped, syntax-highlighted before/after changes before applying them. Unsaved editor buffers are respected.
- Automatic formatting runs only when a matching closing brace is typed, and never reformats unrelated blocks. Comments and strings do not trigger it. Manual document formatting remains available.
- Completion during typing synchronizes unsaved workspace documents and rejects stale server responses.
- Release packages declare Yog CLI >= 0.61.0, Yog Script Analyzer >= 0.1.0, and Rust >= 1.100.0. Older Stable/Nightly releases retain their compatible CLI requirements.

[Release notes](docs/releases/2.10.0.md).

## [2.9.0]

- Independent Stable and Nightly installations, with separate application identities, settings and product-specific tool profiles.
- Use the selected Yog CLI, Rust ABI toolchain, rust-analyzer and development components without silently falling back to incompatible versions. Refresh the profile and language servers when installed tools change.
- Substrate Platform 0.7.0: shared editor menus, quick actions, navigation to implementations, hierarchy, formatting, refactoring previews, structured folding and completion for supported Rust and Yog Script language-server capabilities.
- Semantic highlighting distinguishes generic parameters, attributes and macros; editor intelligence remains language-server driven.
- Release packages include the repository-owned Installer catalog and compatibility descriptor (Yog CLI >= 0.60.0, Rust >= 1.100.0).

[Release notes](docs/releases/2.9.0.md).

## [2.8.0]

- Prepare the Cargo graph for rust-analyzer in Yog projects using Yog CLI 0.59.0.
- Automatically start language servers for opened workspaces, restart failed servers with bounded backoff, and restore unsaved editor buffers.
- Use the required Rust toolchain for rust-analyzer, detect the actual Yog CLI version and report incompatible components.
- Use shared Substrate 0.6.0 themed context menus, select, number and color controls throughout editors and designers.
- Add the shared language-server document outline for text files; the designer retains its widget outline.
- Dock workspace rename reviews and handle file renames with LSP workspace edits and atomic moves.

[Release notes](docs/releases/2.8.0.md).

## [2.7.0]

### Language intelligence

- Shared Substrate LSP integration for Yog Script, Rust and supported structured formats. Enable language servers only for trusted workspaces; Rust requires `rust-analyzer`, YAML requires `yaml-language-server`, TOML requires Taplo, XML/XSD supports LemMinX. JSON and Yog UI markup also provide schema suggestions when available.
- Live semantic highlighting, completion, signature help, diagnostics, Markdown documentation, definition navigation, Find All References and CodeLens reference counts. Availability depends on server capabilities.
- Inline type and parameter-name hints where supplied by the language server; semantic colors are applied through the shared presentation layer. The Yog Script CLI supports analysis of unsaved edits and overload-aware signatures.

### Build and verification

- Substrate Platform 0.5.1 and published Yog SDK crates; Rust 1.100.0, with Yog CLI 0.58.1 for editor checks.
- Native debugging uses `yog-symbols` 0.14.1 and `yog-debugger` 0.20.1 from the beta.6 SDK.
- Real content fixtures are required during CI rather than silently skipped.

See the [2.7.0 release notes](docs/releases/2.7.0.md).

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

[2.7.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.7.0
[2.6.2]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.6.2
[2.6.1]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.6.1
[2.6.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.6.0
[2.5.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.5.0
[releases]: https://github.com/F000NKKK/Yog-IDLE/releases
[2.9.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.9.0
[2.10.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.10.0
