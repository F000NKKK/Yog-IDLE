import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { LanguageInfo } from "substrate-platform-ui";
import { yog } from "../host.generated";
import { ProjectProvider, useProject, workspaceLspHost } from "./ProjectContext";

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
