import { useCallback, useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { Button, CommitTextField, errorText, FormField, FormSection, Icon, IconButton, reportError, StringListField, useT, type CommitResult } from "substrate-platform-ui";
import { useOpenFilesIfAny } from "../openFiles/OpenFilesContext";
import { localConfig, openLocalConfiguration, type LocalConfig, type LocalOverride } from "./localConfig";

export const localConfigKeywords = ["Java", "JDK", "JDK home", "Yog Mod Loader SDK", "local.toml", "Launch environment", "NVIDIA"];

function PathField({ value, label, commit }: { value: string; label: string; commit: (value: string) => Promise<CommitResult> }) {
  const t = useT();
  return (
    <div className="build-path-row">
      <CommitTextField aria-label={label} monospace value={value} placeholder={t("Use installed component")} onCommit={commit} />
      <IconButton title={t("Browse...")} aria-label={t("Browse...")} size={28} onClick={async () => {
        try {
          const chosen = await open({ directory: true, defaultPath: value || undefined });
          if (typeof chosen === "string") {
            const error = await commit(chosen);
            if (error) reportError(error);
          }
        } catch (error) { reportError(errorText(error)); }
      }}>
        <Icon name="folderOpen" />
      </IconButton>
    </div>
  );
}

/** The form and the ordinary local.toml tab edit one machine-level document. */
export function LocalMachineSettings() {
  const t = useT();
  const [config, setConfig] = useState<LocalConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const recheckDisk = useOpenFilesIfAny()?.recheckDisk;
  const reload = useCallback(() => {
    const request = ++seq.current;
    void localConfig.read().then((value) => {
      if (request === seq.current) { setConfig(value); setError(null); }
    }, (failure) => {
      if (request === seq.current) setError(errorText(failure));
    });
  }, []);
  useEffect(() => {
    reload();
    window.addEventListener("focus", reload);
    return () => { window.removeEventListener("focus", reload); ++seq.current; };
  }, [reload]);

  const commit = async (change: LocalOverride): Promise<CommitResult> => {
    // Avoid publishing a stale refresh over a successful commit.
    const request = ++seq.current;
    try {
      const value = await localConfig.set(change);
      if (request === seq.current) { setConfig(value); setError(null); }
      else reload();
      void recheckDisk?.();
      return null;
    } catch (failure) { return errorText(failure); }
  };

  const majors = [...new Set([8, 17, 21, 25, ...Object.keys(config?.java ?? {}).map(Number)])].sort((a, b) => a - b);
  return (
    <FormSection title={t("Machine-local configuration")} actions={<Button onClick={() => void openLocalConfiguration()}>{t("Open local.toml")}</Button>} description={t("These paths override Installer components on this machine. Clear a field to use the installed component.")}>
      {error && <p role="alert" className="project-props-error">{error} <Button onClick={reload}>{t("Reload")}</Button></p>}
      {!config && !error && <p>{t("Loading…")}</p>}
      {config && <>
        <FormField label={t("Yog Mod Loader SDK")} hint={t("Loader SDK or source checkout folder.")}>
          <PathField label={t("Yog Mod Loader SDK")} value={config.loaderSdk} commit={(value) => commit({kind: "loader", expected: config.loaderSdk, value})} />
        </FormField>
        {majors.map((major) => {
          const value = config.java[major] ?? "";
          const label = t("JDK {version} home", { version: String(major) });
          return <FormField key={major} label={label} hint={t("JDK directory containing bin/java and bin/javac, not a Java executable or launch wrapper.")}>
            <PathField label={label} value={value} commit={(next) => commit({kind: "jdk", major, expected: value, value: next})} />
          </FormField>;
        })}
        <FormField label={t("Launch environment")} hint={t("KEY=VALUE pairs for launching the game, e.g. NVIDIA offload variables. Does not change the JDK used to compile.")}>
          <StringListField monospace value={config.launchEnv} placeholder="KEY=VALUE" validateItem={(value) => /^[^=\0]+=/.test(value) ? null : t("Enter KEY=VALUE")} onCommit={(value) => commit({kind: "launchEnv", expected: config.launchEnv, value})} />
        </FormField>
      </>}
    </FormSection>
  );
}
