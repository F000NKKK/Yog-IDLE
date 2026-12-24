import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { activeLspSessions, hostFiles, lspSession, type LanguageInfo } from "substrate-platform-ui";
import { yog } from "../host.generated";
import { ProjectProvider, useProject, workspaceLspHost } from "./ProjectContext";
import type { ManifestSdk } from "./useProjectSdkRevision";

it("automatically loads analyzers for opened workspaces, ignores stale catalogs, and supports explicit disable/re-enable", async () => {
  const box = document.createElement("div");
  const react = createRoot(box);
  const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const oldScope = scope.IS_REACT_ACT_ENVIRONMENT;
  scope.IS_REACT_ACT_ENVIRONMENT = true;
  const command = `plugin:${yog.project.projectOpen.plugin}|${yog.project.projectOpen.command}`;
  mockIPC((name, params) => name === command
    ? { root: (params as { path: string }).path, name: "test", kind: null }
    : undefined);
  const catalog: LanguageInfo[] = [{ id: "yaml", extensions: ["yaml", "yml"], fileNames: [], hasServer: true }];
  let resolve!: (languages: LanguageInfo[]) => void;
  const load = vi.spyOn(workspaceLspHost, "languages")
    .mockReturnValueOnce(new Promise((done) => { resolve = done; }))
    .mockResolvedValue(catalog);
  let current!: ReturnType<typeof useProject>;
  function Probe() { current = useProject(); return null; }

  try {
    await act(async () => { react.render(<ProjectProvider><Probe /></ProjectProvider>); });
    await act(async () => { await current.openPath("/work/one", "folder"); });
    expect(load).toHaveBeenCalledTimes(1);
    expect(current.languageServersEnabled).toBe(true);
    await act(async () => { await current.openPath("/work/two", "folder"); });
    await act(async () => resolve(catalog));
    expect(current.languageServersEnabled).toBe(true);
    expect(current.languages).toEqual(catalog);
    expect(load).toHaveBeenCalledTimes(2);

    await act(async () => current.toggleLanguageServers());
    expect(current.languageServersEnabled).toBe(false);
    expect(current.languages).toEqual([]);
    await act(async () => current.toggleLanguageServers());
    expect(current.languageServersEnabled).toBe(true);
    expect(current.languages).toEqual(catalog);
  } finally {
    await act(async () => react.unmount());
    load.mockRestore();
    clearMocks();
    localStorage.removeItem("yog-idle.lastOpened");
    localStorage.removeItem("yog-idle.recentFolders");
    scope.IS_REACT_ACT_ENVIRONMENT = oldScope;
  }
});

it("restarts analyzer discovery only when the product's tool revision changes", async () => {
  const box = document.createElement("div");
  const react = createRoot(box);
  const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const oldScope = scope.IS_REACT_ACT_ENVIRONMENT;
  scope.IS_REACT_ACT_ENVIRONMENT = true;
  const open = `plugin:${yog.project.projectOpen.plugin}|${yog.project.projectOpen.command}`;
  const status = `plugin:${yog.app.toolsStatus.plugin}|${yog.app.toolsStatus.command}`;
  let revision = "profile-one";
  mockIPC((name, params) => {
    if (name === open) return { root: (params as { path: string }).path, name: "test", kind: null };
    if (name === status) return { profileRevision: revision };
    return undefined;
  });
  const catalog: LanguageInfo[] = [{ id: "rust", extensions: ["rs"], fileNames: [], hasServer: true }];
  const load = vi.spyOn(workspaceLspHost, "languages").mockResolvedValue(catalog);
  let current!: ReturnType<typeof useProject>;
  function Probe() { current = useProject(); return null; }
  try {
    await act(async () => { react.render(<ProjectProvider><Probe /></ProjectProvider>); });
    await act(async () => { await current.openPath("/work/profile", "folder"); });
    expect(load).toHaveBeenCalledTimes(1);
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(load).toHaveBeenCalledTimes(1);
    revision = "profile-two";
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(load).toHaveBeenCalledTimes(2);
    expect(current.languages).toEqual(catalog);
    expect(current.languageServersEnabled).toBe(true);
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(load).toHaveBeenCalledTimes(2);
  } finally {
    await act(async () => react.unmount());
    load.mockRestore();
    clearMocks();
    localStorage.removeItem("yog-idle.lastOpened");
    localStorage.removeItem("yog-idle.recentFolders");
    scope.IS_REACT_ACT_ENVIRONMENT = oldScope;
  }
});

it("explicitly disabling language servers retires a running Rust process and keeps it off", async () => {
  const box = document.createElement("div");
  const react = createRoot(box);
  const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const oldScope = scope.IS_REACT_ACT_ENVIRONMENT;
  scope.IS_REACT_ACT_ENVIRONMENT = true;
  const root = "/work/disable-rust";
  const open = `plugin:${yog.project.projectOpen.plugin}|${yog.project.projectOpen.command}`;
  mockIPC((name, params) => name === open
    ? { root: (params as { path: string }).path, name: "test", kind: null }
    : undefined);
  const catalog: LanguageInfo[] = [{ id: "rust", extensions: ["rs"], fileNames: [], hasServer: true }];
  const load = vi.spyOn(workspaceLspHost, "languages").mockResolvedValue(catalog);
  const start = vi.spyOn(workspaceLspHost, "start").mockResolvedValue({});
  const stop = vi.spyOn(workspaceLspHost, "stop").mockResolvedValue(undefined);
  const notification = vi.spyOn(workspaceLspHost, "onNotification").mockResolvedValue(() => {});
  const output = vi.spyOn(workspaceLspHost, "onOutput").mockResolvedValue(() => {});
  let current!: ReturnType<typeof useProject>;
  function Probe() { current = useProject(); return null; }
  try {
    await act(async () => { react.render(<ProjectProvider><Probe /></ProjectProvider>); });
    await act(async () => { await current.openPath(root, "folder"); });
    await lspSession(workspaceLspHost, root, "rust").start();
    expect(start).toHaveBeenCalledExactlyOnceWith(root, "rust");
    expect(activeLspSessions(root)).toHaveLength(1);
    await act(async () => current.toggleLanguageServers());
    await vi.waitFor(() => expect(stop).toHaveBeenCalledExactlyOnceWith(root, "rust"));
    expect(activeLspSessions(root)).toHaveLength(0);
    expect(current.languageServersEnabled).toBe(false);
    expect(current.languages).toEqual([]);
    const previousLoads = load.mock.calls.length;
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(load).toHaveBeenCalledTimes(previousLoads);
    expect(start).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => react.unmount());
    load.mockRestore(); start.mockRestore(); stop.mockRestore();
    notification.mockRestore(); output.mockRestore();
    clearMocks();
    localStorage.removeItem("yog-idle.lastOpened");
    localStorage.removeItem("yog-idle.recentFolders");
    scope.IS_REACT_ACT_ENVIRONMENT = oldScope;
  }
});

it("refreshes only the saved SDK declaration and serializes overlapping server restarts", async () => {
  const box = document.createElement("div");
  const react = createRoot(box);
  const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const oldScope = scope.IS_REACT_ACT_ENVIRONMENT;
  scope.IS_REACT_ACT_ENVIRONMENT = true;
  const root = "/work/sdk-project";
  const open = `plugin:${yog.project.projectOpen.plugin}|${yog.project.projectOpen.command}`;
  const status = `plugin:${yog.app.toolsStatus.plugin}|${yog.app.toolsStatus.command}`;
  const sdkRead = `plugin:${yog.project.projectSdkSelection.plugin}|${yog.project.projectSdkSelection.command}`;
  let sdk: ManifestSdk = { kind: "selected", version: "1.0.0" };
  let failRead = false;
  let reads = 0;
  mockIPC((name, params) => {
    if (name === open) return { root: (params as { path: string }).path, name: "test", kind: "yog", sdkSelection: sdk };
    if (name === status) return { profileRevision: "same-profile" };
    if (name === sdkRead) {
      reads++;
      if (failRead) return Promise.reject("temporary invalid TOML");
      return sdk;
    }
    return undefined;
  });
  let changed: (paths: string[]) => void = () => {};
  const filesChanged = vi.spyOn(hostFiles, "onChanged").mockImplementation(async handler => {
    changed = handler;
    return () => {};
  });
  const watch = vi.spyOn(hostFiles, "watch").mockResolvedValue(undefined);
  const catalog: LanguageInfo[] = [{ id: "rust", extensions: ["rs"], fileNames: [], hasServer: true }];
  const load = vi.spyOn(workspaceLspHost, "languages").mockResolvedValue(catalog);
  const start = vi.spyOn(workspaceLspHost, "start").mockResolvedValue({});
  let finishStop!: () => void;
  const stop = vi.spyOn(workspaceLspHost, "stop").mockReturnValueOnce(new Promise<void>(resolve => { finishStop = resolve; }));
  const notification = vi.spyOn(workspaceLspHost, "onNotification").mockResolvedValue(() => {});
  const output = vi.spyOn(workspaceLspHost, "onOutput").mockResolvedValue(() => {});
  let current!: ReturnType<typeof useProject>;
  function Probe() { current = useProject(); return null; }

  try {
    await act(async () => { react.render(<ProjectProvider><Probe /></ProjectProvider>); });
    await act(async () => { await current.openPath(root, "project"); });
    expect(reads).toBe(1);
    expect(load).toHaveBeenCalledTimes(1);
    await lspSession(workspaceLspHost, root, "rust").start();
    const baselineLoads = load.mock.calls.length;
    await act(async () => changed(["/other/yog.toml", root + "/src/main.ys"]));
    expect(reads).toBe(1);
    await act(async () => changed([root + "/yog.toml"])); // comment or mod metadata edit
    expect(reads).toBe(2);
    expect(load).toHaveBeenCalledTimes(baselineLoads);
    failRead = true;
    await act(async () => changed([root + "/yog.toml"]));
    expect(load).toHaveBeenCalledTimes(baselineLoads);
    failRead = false;

    sdk = { kind: "selected", version: "2.0.0" };
    await act(async () => changed([root + "/yog.toml"]));
    expect(stop).toHaveBeenCalledExactlyOnceWith(root, "rust");
    expect(current.languages).toEqual([]);
    sdk = { kind: "selected", version: "3.0.0" };
    await act(async () => changed([root + "/yog.toml"]));
    expect(load).toHaveBeenCalledTimes(baselineLoads); // old process still shutting down
    await act(async () => finishStop());
    expect(load).toHaveBeenCalledTimes(baselineLoads + 1);
    expect(current.languages).toEqual(catalog);
    expect(activeLspSessions(root)).toHaveLength(0);

    sdk = { kind: "default" };
    await act(async () => window.dispatchEvent(new Event("focus"))); // external manifest removal
    expect(load).toHaveBeenCalledTimes(baselineLoads + 2);
    await act(async () => window.dispatchEvent(new Event("focus")));
    expect(load).toHaveBeenCalledTimes(baselineLoads + 2);
  } finally {
    await act(async () => react.unmount());
    load.mockRestore(); start.mockRestore(); stop.mockRestore();
    notification.mockRestore(); output.mockRestore();
    filesChanged.mockRestore(); watch.mockRestore();
    clearMocks();
    localStorage.removeItem("yog-idle.lastOpened");
    localStorage.removeItem("yog-idle.recentProjects");
    scope.IS_REACT_ACT_ENVIRONMENT = oldScope;
  }
});

it("ignores a late SDK read from a closed workspace and matches a Windows manifest watch", async () => {
  const box = document.createElement("div");
  const react = createRoot(box);
  const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const oldScope = scope.IS_REACT_ACT_ENVIRONMENT;
  scope.IS_REACT_ACT_ENVIRONMENT = true;
  const oldRoot = "/work/old";
  const root = "\\\\?\\D:\\Projects\\Probe";
  const open = `plugin:${yog.project.projectOpen.plugin}|${yog.project.projectOpen.command}`;
  const status = `plugin:${yog.app.toolsStatus.plugin}|${yog.app.toolsStatus.command}`;
  const sdkRead = `plugin:${yog.project.projectSdkSelection.plugin}|${yog.project.projectSdkSelection.command}`;
  let oldResolve!: (sdk: ManifestSdk) => void;
  let sdk: ManifestSdk = { kind: "selected", version: "2.0.0" };
  let reads = 0;
  mockIPC((name, params) => {
    if (name === open) return { root: (params as { path: string }).path, name: "test", kind: "yog", sdkSelection: sdk };
    if (name === status) return { profileRevision: "same" };
    if (name === sdkRead) {
      if ((params as { projectRoot: string }).projectRoot === oldRoot) return new Promise<ManifestSdk>(resolve => { oldResolve = resolve; });
      reads++;
      return sdk;
    }
    return undefined;
  });
  let changed: (paths: string[]) => void = () => {};
  const filesChanged = vi.spyOn(hostFiles, "onChanged").mockImplementation(async handler => { changed = handler; return () => {}; });
  const watch = vi.spyOn(hostFiles, "watch").mockResolvedValue(undefined);
  const catalog: LanguageInfo[] = [{ id: "rust", extensions: ["rs"], fileNames: [], hasServer: true }];
  const load = vi.spyOn(workspaceLspHost, "languages").mockResolvedValue(catalog);
  let current!: ReturnType<typeof useProject>;
  function Probe() { current = useProject(); return null; }
  try {
    await act(async () => { react.render(<ProjectProvider><Probe /></ProjectProvider>); });
    await act(async () => { await current.openPath(oldRoot, "project"); });
    await act(async () => { await current.openPath(root, "project"); });
    expect(load).toHaveBeenCalledTimes(2);
    expect(reads).toBe(1);
    await act(async () => oldResolve({ kind: "selected", version: "9.0.0" }));
    expect(load).toHaveBeenCalledTimes(2);
    sdk = { kind: "selected", version: "3.0.0" };
    await act(async () => changed(["d:\\projects\\probe\\yog.toml"]));
    expect(reads).toBe(2);
    expect(load).toHaveBeenCalledTimes(3);
  } finally {
    await act(async () => react.unmount());
    load.mockRestore(); filesChanged.mockRestore(); watch.mockRestore();
    clearMocks();
    localStorage.removeItem("yog-idle.lastOpened");
    localStorage.removeItem("yog-idle.recentProjects");
    scope.IS_REACT_ACT_ENVIRONMENT = oldScope;
  }
});
