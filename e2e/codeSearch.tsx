// Actual CodeSearch and PlatformShell, with a browser test host that bridges
// to real stdio language servers. No generated symbol fixtures are used.
import { createRoot } from "react-dom/client";
import { rust } from "@codemirror/lang-rust";
import { CodeEditor, onOpenFileRequest, PlatformShell, ThemeProvider, StateStoreProvider, localStorageStore } from "substrate-platform-ui";
import { OpenFilesContext, type OpenFilesContextValue } from "../src/openFiles/OpenFilesContext";
import { ProjectProvider } from "../src/project/ProjectContext";
import { CodeSearch } from "../src/search/CodeSearch";
import "../src/locales/ru";
import "../src/locales/zh";

const fixtureTabs = { tabs: [] } as OpenFilesContextValue;
onOpenFileRequest(request => Object.assign(window, { codeSearchOpened: request }));

function Panel() {
  return <div style={{ height: "100%" }}>
    <CodeEditor path="/fixture/src/lib.rs" content={"mod support;\npub fn run() -> u32 { support::read_symbol() }\n"} onChange={() => {}} language={rust()} />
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
