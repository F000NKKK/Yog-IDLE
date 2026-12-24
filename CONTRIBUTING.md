# Contributing to Yog-IDLE

Thanks for wanting to help with Yog IDLE, the IDE for Yog mods. Bug reports, ideas, documentation
fixes and code are all welcome.

## Reporting a bug

Open an [issue](https://github.com/F000NKKK/Yog-IDLE/issues/new/choose) with:

- what you did, what you expected and what happened instead;
- your operating system, Minecraft version and loader (Fabric, NeoForge or Forge);
- the log or a screenshot, if there is one.

Search the existing issues first — someone may have reported it already.
Security problems are not reported in issues: see [SECURITY.md](SECURITY.md).

## Suggesting a feature

Open an issue describing the problem you want solved before writing a lot of
code, so we can agree on the approach first.

## Making a change

1. Fork the repository and create a branch from `master`.
2. Make the change, with tests where it makes sense.
3. Check that everything builds and the tests pass:

   ```bash
   npm ci
   npm run build
   npm test
   cargo fmt --manifest-path src-tauri/Cargo.toml --all --check
   cargo test --manifest-path src-tauri/Cargo.toml --locked
   npm run tauri dev
   ```

4. Open a pull request that explains what changed and why.

Use the [checkout layout in the README](README.md#-building-from-source) first. IDLE loads the Substrate UI sources by relative path and the Rust crates from crates.io. Generic IDE pieces (docking, editors, widgets) belong in Substrate-Platform; Yog-specific features stay here. Use English source keys for interface text and add Russian and Simplified Chinese translations in matching `src/locales/ru.*.ts` and `src/locales/zh.*.ts` files. Keep placeholders unchanged and do not duplicate keys provided by Substrate.

## Nightly packaging

The Stable config remains `src-tauri/tauri.conf.json`. A Nightly package uses
its own application identifier, executable, package name and version; the
app's configuration and WebView storage are therefore separate from Stable.
It uses the same project files and installed development tools, not copies of
those tools. Generate a local Nightly config from a UTC build stamp:

```bash
node .github/scripts/nightly-config.mjs nightly-20261223-031020 /tmp/idle-nightly.json
npm run tauri build -- --config /tmp/idle-nightly.json --bundles deb
```

This builds a local package only (Linux example). CI checks its Debian package
and executable identities. Release publication accepts an exact, previously verified `nightly-YYYYMMDD-HHMMSS`
tag and checks its own prerelease asset matrix. Nightly builds are not promoted
to Stable. This local command does not create a release or tag; Installer
catalog integration and validation on all platforms are still in development.

## macOS packaging

Automatic CI and release jobs cross-build both macOS architectures on Linux
using the pinned Zig/SDK image. The release includes the universal
`.app.tar.gz` (deployment targets: Intel 10.13, Apple Silicon 11.0). The packager preserves
each channel's bundle identity, icon, executable, version and debugger
entitlement, seals resources and validates the ad-hoc code signature on
both Mach-O slices. It does not create a DMG or perform Developer ID
notarization. Cross-compilation does not run macOS executables.

For native testing, use the manual **macOS native diagnostics** Actions
workflow; it does not publish. Supply the optional CI run ID to test the actual Linux-built archives on macOS. On a Mac with Xcode command-line tools
installed, the native Tauri bundler is also available locally:

```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm ci
npm run tauri build -- --target universal-apple-darwin --bundles app,dmg
```

For Nightly, supply the generated Nightly JSON with `--config` as shown
above. Native verification can use `codesign --verify --deep --strict`
on the resulting application. Local builds and diagnostic artifacts
never publish automatically.

## Style

- Code reads like the code around it: same naming, idioms and comment density.
- Rust is formatted with `cargo fmt`; TypeScript follows the existing formatting.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/):
  `feat(scope): …`, `fix(scope): …`, `docs: …`, `build(deps): …`, `chore: …`.
- The project is in active development: an outdated API is replaced, not kept
  alongside the new one.

## License

The project is dual-licensed (AGPL-3.0 and a [commercial license](COMMERCIAL-LICENSE.md)).
By contributing you agree that your contribution is licensed under the
[AGPL-3.0](LICENSE) and may also be distributed under the commercial license.

## Code of conduct

Everyone taking part is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
