import { useCallback, useEffect, useRef } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { Button, CheckField, CommitTextField, FormField, FormPage, FormSection, Icon, IconButton, notify, SETTINGS_HISTORY, t, undoable, useGlobalState, useGlobalStateStore, useT } from "substrate-platform-ui";
import {
  BUILD_SETTINGS_KEY,
  applyBuildSettings,
  isBuildSettings,
  missingTools,
  normalizeBuildSettings,
  openInstaller,
  toolsStatus,
  useToolsStatus,
  type BuildSettings,
} from "./toolsStore";
import { LocalMachineSettings, localConfigKeywords } from "./LocalMachineSettings";
import "./Build.css";

/** The Build page's labels — for Options' search. */
export const buildSettingsKeywords = [...localConfigKeywords, "Build for this platform only", "Local yog-api crate", "YOG_API_PATH", "YOG_TARGETS", "Yog Installer", "Rust toolchain", "Required Rust version", "Installed Rust compiler", "Yog CLI version", "Rust language server (rust-analyzer)", "Yog Script language server (yog-script-analyzer)", "Rust standard library sources (rust-src)"];

/** The options, read and written through `state.json`, handed to the backend on every change; undoable. */
function useBuildSettings(): [BuildSettings, (patch: Partial<BuildSettings>) => void] {
  const [stored, setStored] = useGlobalState<unknown>(BUILD_SETTINGS_KEY, {}, isBuildSettings);
  const settings = normalizeBuildSettings(stored);
  const latest = useRef(settings);
  latest.current = settings;
  const change = useCallback(
    (patch: Partial<BuildSettings>) => {
      const apply = (value: BuildSettings) => {
        latest.current = value;
        setStored(value);
        void applyBuildSettings(value);
      };
      undoable(SETTINGS_HISTORY, latest.current, { ...latest.current, ...patch }, apply, `build:${Object.keys(patch).join(",")}`);
    },
    [setStored],
  );
  return [settings, change];
}

/**
 * Tools > Options > Build: how mods are built here. What's installed —
 * the CLI, Rust, JDKs, the loader SDK — is Yog Installer's.
 */
export function BuildSettingsPage() {
  const t = useT();
  const [settings, change] = useBuildSettings();
  const status = useToolsStatus();
  return (
    <FormPage title={t("Build")} actions={<Button onClick={() => void openInstaller()}>{t("Yog Installer...")}</Button>}>
      <FormSection title={t("Build")}>
        <FormField label={t("Local yog-api crate")} hint={t("Builds every mod against this yog-api (YOG_API_PATH) instead of crates.io — needed for hot reload of a locally built loader.")}>
          <div className="build-path-row">
            <CommitTextField value={settings.yogApiPath} placeholder="crates.io" onCommit={(text) => change({ yogApiPath: text.trim() })} />
            <IconButton
              size={28}
              title={t("Browse...")}
              aria-label={t("Browse...")}
              onClick={async () => {
                const chosen = await open({ directory: true, defaultPath: settings.yogApiPath || undefined });
                if (typeof chosen === "string") change({ yogApiPath: chosen });
              }}
            >
              <Icon name="folderOpen" />
            </IconButton>
          </div>
        </FormField>
        <CheckField checked={settings.hostOnly} onChange={(hostOnly) => change({ hostOnly })} label={t("Build for this platform only ({platform})", { platform: status?.hostTag ?? "?" })} />
      </FormSection>
      <LocalMachineSettings />
      <FormSection title={t("Rust toolchain")}>
        <FormField label={t("Required Rust version")}>
          {status?.requiredRustToolchain ?? "—"}
        </FormField>
        <FormField label={t("Yog CLI version")}>
          {status ? (status.cliVersion ?? t(status.yog ? "Failed" : "Not installed")) : "—"}
        </FormField>
        {status?.profileError && <FormField label={t("Failed")}>{status.profileError}</FormField>}
        <FormField label={t("Yog Script language server (yog-script-analyzer)")}>
          {status ? (status.scriptAnalyzerVersion ? (status.scriptAnalyzerCompatible ? status.scriptAnalyzerVersion : `${status.scriptAnalyzerVersion} (${t("Incompatible version")})`) : t(status.scriptAnalyzerError ? "Failed" : "Not installed")) : "—"}
        </FormField>
        {status?.scriptAnalyzerError && <FormField label={t("Failed")}>{status.scriptAnalyzerError}</FormField>}
        <FormField label={t("Yog CLI toolchain")}>
          {status?.cliRustToolchain ?? "—"}
        </FormField>
        <FormField label={t("Installed Rust compiler")}>
          {status?.rustc ?? t("Not installed")}
        </FormField>
        <FormField label={t("Rust language server (rust-analyzer)")}>
          {status ? (status.rustAnalyzer ?? t("Not installed")) : "—"}
        </FormField>
        <FormField label={t("Rust standard library sources (rust-src)")}>
          {status ? t(status.rustSourceReady ? "Rust sources installed" : "Not installed") : "—"}
        </FormField>
      </FormSection>
    </FormPage>
  );
}

/**
 * Mounted once: hands the stored options to the backend, then tells once
 * when something Yog needs isn't installed — Yog Installer sets it up.
 */
export function BuildSettingsSync() {
  const store = useGlobalStateStore();
  const checked = useRef(false);
  useEffect(() => {
    if (store.scope !== "global" || checked.current) return;
    checked.current = true;
    void applyBuildSettings(normalizeBuildSettings(store.get(BUILD_SETTINGS_KEY))).then(async () => {
      const missing = missingTools(await toolsStatus());
      if (missing.length === 0) return;
      notify({
        level: "warn",
        message: t("Yog needs components that aren't installed: {names}. Tools > Yog Installer... sets them up.", { names: missing.map((n) => t(n)).join(", ") }),
        timeout: 0,
      });
    });
  }, [store]);
  return null;
}
