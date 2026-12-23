import { useEffect, useState } from "react";
import { yog } from "../host.generated";
import { invokeCommand } from "substrate-platform-ui";

/** Tools > Options > Build (`tools::Settings`). */
export interface BuildSettings {
  hostOnly: boolean;
  /** Empty: yog-api from crates.io. */
  yogApiPath: string;
}

export const DEFAULT_BUILD_SETTINGS: BuildSettings = { hostOnly: false, yogApiPath: "" };

/** Key in the app-wide `state.json` — `tools::SETTINGS_KEY`. */
export const BUILD_SETTINGS_KEY = "build.settings";

export function isBuildSettings(value: unknown): boolean {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A stored value with any missing key filled in from the defaults. */
export function normalizeBuildSettings(value: unknown): BuildSettings {
  return { ...DEFAULT_BUILD_SETTINGS, ...(isBuildSettings(value) ? (value as Partial<BuildSettings>) : {}) };
}

/** Hands the options to the backend, for every `yog`/cargo it starts. */
export function applyBuildSettings(settings: BuildSettings): Promise<void> {
  return invokeCommand(yog.app.toolsSettingsSet, { settings });
}

/** `tools::Status` — what Yog needs here and has. */
export interface ToolsStatus {
  yog: string | null;
  loaderSdk: string | null;
  installer: string | null;
  hostTag: string | null;
  requiredRustToolchain: string;
  cliRustToolchain: string | null;
  cliVersion: string | null;
  cliCompatible: boolean;
  rustc: string | null;
  rustReady: boolean;
  rustAnalyzer: string | null;
  rustSourceReady: boolean;
  scriptAnalyzerVersion: string | null;
  scriptAnalyzerCompatible: boolean;
  scriptAnalyzerError: string | null;
  profileError?: string | null;
  profileRevision?: string | null;
}

export function toolsStatus(): Promise<ToolsStatus> {
  return invokeCommand<ToolsStatus>(yog.app.toolsStatus);
}

/** What Yog needs and this machine hasn't (English names, shown through `t`). */
export function missingTools(status: ToolsStatus): string[] {
  return [status.yog ? null : "Yog CLI",
    !status.scriptAnalyzerVersion ? "Yog Script language server (yog-script-analyzer)" : !status.scriptAnalyzerCompatible ? "Compatible Yog Script language server" : null, status.loaderSdk ? null : "Yog Mod Loader SDK",
    status.rustReady ? null : "Rust toolchain",
    status.rustReady && !status.rustAnalyzer ? "Rust language server (rust-analyzer)" : null,
    status.rustReady && !status.rustSourceReady ? "Rust standard library sources (rust-src)" : null,
    status.yog && !status.cliCompatible ? "Compatible Yog CLI" : null].filter((n): n is string => n !== null);
}

/** Refresh when a user returns from Installer; coalesce overlapping probes. */
export function watchToolsStatus(
  read: () => Promise<ToolsStatus>,
  publish: (status: ToolsStatus | null) => void,
  events: EventTarget,
): () => void {
  let disposed = false;
  let running = false;
  let pending = false;
  const refresh = () => {
    if (disposed) return;
    if (running) {
      pending = true;
      return;
    }
    running = true;
    const complete = (status: ToolsStatus | null) => {
      running = false;
      if (disposed) return;
      if (pending) {
        pending = false;
        refresh();
      } else {
        publish(status);
      }
    };
    void read().then(complete, () => complete(null));
  };
  events.addEventListener("focus", refresh);
  refresh();
  return () => {
    disposed = true;
    events.removeEventListener("focus", refresh);
  };
}

/** Read the current toolchain when mounted and after returning to IDLE. */
export function useToolsStatus(): ToolsStatus | null {
  const [status, setStatus] = useState<ToolsStatus | null>(null);
  useEffect(() => watchToolsStatus(toolsStatus, setStatus, window), []);
  return status;
}

/** Tools > Yog Installer: starts it, or opens where to download it. */
export function openInstaller(): Promise<void> {
  return invokeCommand<void>(yog.app.openInstaller);
}
