# Changelog

## Unreleased

### Added

- Yog Script syntax highlighting for `.ys` files, with classes, distinct enum types and variants, nested types, methods, properties and macros colored by the active editor theme.
- With a current Yog CLI, semantic highlighting uses the analyzer’s resolved symbols across project files, including enum variants, in unsaved edits.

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

[2.6.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.6.0
[2.5.0]: https://github.com/F000NKKK/Yog-IDLE/releases/tag/v2.5.0
[releases]: https://github.com/F000NKKK/Yog-IDLE/releases
