// Actual CodeSearch and PlatformShell, with a browser test host that bridges
// to real stdio language servers. No generated symbol fixtures are used.
import { createRoot } from "react-dom/client";
import { RustEditor, onOpenFileRequest, PlatformShell, ThemeProvider, StateStoreProvider, localStorageStore } from "substrate-platform-ui";
import { OpenFilesContext, type OpenFilesContextValue } from "../src/openFiles/OpenFilesContext";
import { ProjectProvider } from "../src/project/ProjectContext";
import { CodeSearch } from "../src/search/CodeSearch";
import "../src/locales/ru";
import "../src/locales/zh";

// The fixture has no open-file mutations: Code Search publishes a real
// file-open request through the shared bus, which the test observes.
const unsupported = (): never => { throw new Error("Unexpected open-file operation in Code Search fixture"); };
const fixtureTabs: OpenFilesContextValue = {
  tabs: [], panels: [], hasDirty: false, rememberedViews: () => ({}),
  open: unsupported, updateContent: unsupported, setSideState: unsupported,
  closeTab: unsupported, closeTabs: unsupported, closeAll: unsupported,
  setPinned: unsupported, setView: unsupported, save: unsupported, saveAs: unsupported,
  confirmUnsaved: unsupported, discardAll: unsupported, saveAll: unsupported,
  pathRenamed: unsupported, pathRemoved: unsupported, recheckDisk: unsupported,
  chooseView: unsupported,
};
onOpenFileRequest(request => Object.assign(window, { codeSearchOpened: request }));

function Panel() {
  return <div style={{ height: "100%" }}>
    <RustEditor path="/fixture/src/lib.rs" content={"mod support;\npub fn run() -> u32 { support::read_symbol() }\n"} onChange={() => {}} />
    <CodeSearch onClose={() => {}} />
  </div>;
}

createRoot(document.getElementById("root")!).render(
  <ThemeProvider><StateStoreProvider store={localStorageStore}>
    <ProjectProvider>
      <OpenFilesContext.Provider value={fixtureTabs}>
        <PlatformShell main={{ id: "fixture", title: "src/lib.rs", component: Panel }} toolWindows={{}} />
      </OpenFilesContext.Provider>
    </ProjectProvider>
  </StateStoreProvider></ThemeProvider>,
);
