// Actual CodeSearch and PlatformShell, with a browser test host that bridges
// to real stdio language servers. No generated symbol fixtures are used.
import { useMemo } from "react";
import { createRoot } from "react-dom/client";
import { RustEditor, CodeEditor, type EditorView, FindResultsPanel, RenameHost, RenamePreviewPanel, RENAME_PREVIEW_PANEL, HierarchyHost, HierarchyPanel, HIERARCHY_PANEL, lspExtension, lspSession, onOpenFileRequest, PlatformShell, ThemeProvider, StateStoreProvider, localStorageStore } from "substrate-platform-ui";
import { OpenFilesContext, type OpenFilesContextValue } from "../src/openFiles/OpenFilesContext";
import { ProjectProvider, useProject, workspaceLspHost } from "../src/project/ProjectContext";
import { CodeSearch } from "../src/search/CodeSearch";
import { yogScriptLanguage } from "@yog/script-language";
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

function exposeNavigationPoint(view: EditorView) {
  Object.assign(window, {
    navigationDocument: () => view.state.doc.toString(),
    navigationSelect: (linePrefix: string, word: string, caret = false) => {
      const lines = view.state.doc.toString().split("\n");
      const index = lines.findIndex(line => line.includes(linePrefix));
      if (index < 0) throw new Error("Missing selection source line");
      const start = lines[index].indexOf(word);
      if (start < 0) throw new Error("Missing selection source text");
      const from = view.state.doc.line(index + 1).from + start;
      view.dispatch({selection:{anchor:caret?from+word.length:from,head:from+word.length},scrollIntoView:true});
      view.focus();
    },
    navigationSelection: () => view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to),
    navigationPoint: (linePrefix: string, word: string) => {
      const lines = view.state.doc.toString().split("\n");
      const index = lines.findIndex(line => line.includes(linePrefix));
      if (index < 0) throw new Error("Missing navigation source line");
      const start = lines[index].indexOf(word);
      if (start < 0) throw new Error("Missing navigation source token");
      const coords = view.coordsAtPos(view.state.doc.line(index + 1).from + start + 1);
      if (!coords) throw new Error("Navigation source is not visible");
      return { x: coords.left + 1, y: (coords.top + coords.bottom) / 2 };
    },
  });
}

const navigationText = "mod support;\npub fn run() -> u32 { support::read_symbol() }\ntrait Readable { fn read(&self); }\nstruct First;\nstruct Second;\nimpl Readable for First { fn read(&self) {} }\nimpl Readable for Second { fn read(&self) {} }\nfn use_type() { let reader = First; reader.read(); }\nfn assist_probe() {\n    let inferred = 41_u32;\n    let _ = inferred;\n}\nfn snippet_target(value: u32) -> u32 { value }\nfn snippet_probe() {\n    snip\n}\n\nfn refactor_probe(value: u32) -> u32 { value + 1 }\ntrait ImplementProbe { fn produce(&self) -> u32; }\nstruct ImplementTarget;\nimpl ImplementProbe for ImplementTarget {}\nstruct ExtractProbe;\nimpl ExtractProbe { fn measure(&self) -> u32 { 4 } }\nmod split_probe { pub fn greet() -> u32 { 42 } }\n";
function RustNavigationEditor({ root }: { root: string }) {
  const path = root + "/src/lib.rs";
  const extensions = useMemo(() => [lspExtension(lspSession(workspaceLspHost, root, "rust"), path)], [root, path]);
  return <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
    <div style={{ height: "58%", minHeight: 0 }}>
      <RustEditor path={path} content={navigationText} onChange={() => {}} extensions={extensions}
        onViewReady={exposeNavigationPoint} />
    </div>
    <div style={{ flex: "1 1 0", minHeight: 0, borderTop: "1px solid var(--sp-border-strong)" }}><FindResultsPanel /></div>
  </div>;
}
const yogNavigationText = "ScriptReader UseReader() { let reader = new ScriptReader(); return reader; }\ninterface ScriptContract { i32 Read(i32 value); }\nclass ScriptFold {\n    i32 Value;\n}\ni32 RunHierarchy() => HierarchyTarget.Compute(3);\ni32 RefactorProbe(i32 value) { return value + 1; }\n";
const interfaceProbeText = "interface ActionContract { i32 Measure(i32 value); void Stop(); }\nclass ActionImpl : ActionContract {\n}\n";
const snippetProbeText = "class SnippetTarget { public static i32 Multiply(i32 left, i32 right) => left * right; }\ni32 Use() => SnippetTarget.Mul;\n";
const importProbeText = "void UseType(Imp value) { let x = move value; }\n";
const scrollProbeText = Array.from({length:270},(_,i)=>"i32 Scroll"+i+"(i32 value) { let result = value + 1; return result; }").join("\n")+"\n";
const formatProbeText = "mod FormatProbe {\n i32 A=1;\n i32 B=2;\n}\n";
const extractContractText="public class ExtractExample {\n    public i32 Measure(i32 value) => value;\n    public i32 Measure(string value) => 0;\n    private i32 Hidden() => 5;\n}\n";
const pullContractText="interface PullContract {}\nclass PullReader : PullContract { public i32 Read(i32 value) => value + 1; }\ni32 UsePull(PullReader reader) => reader.Read(2);\n";
const fileContractText="public class FileProbe {\n    public i32 Measure(i32 value) => value;\n}\n";
const moveTypeText="public class MoveProbe { public i32 Read() => 3; }\nclass KeepProbe {}\n";
const propertyPullText="interface PropertyContract {}\nclass PropertyReader : PropertyContract {\n    public i32 Count { get; set; }\n}\n";
const basePullText="public class BaseShell {\n}\npublic class DerivedShell : BaseShell {\n    public i32 Read(i32 value) => value + 1;\n    public i32 Count => 3;\n}\n";
function scriptFixture() {
  const params=new URLSearchParams(location.search);
  if(params.has("interfaceProbe"))return {file:"InterfaceAction.ys",text:interfaceProbeText};
  if(params.has("snippetProbe"))return {file:"Completion.ys",text:snippetProbeText};
  if(params.has("importProbe"))return {file:"ImportUse.ys",text:importProbeText};
  if(params.has("extractContract"))return {file:"ExtractContract.ys",text:extractContractText};
  if(params.has("fileContract"))return {file:"FileContract.ys",text:fileContractText};
  if(params.has("propertyPull"))return {file:"PropertyPull.ys",text:propertyPullText};
  if(params.has("basePull"))return {file:"BasePull.ys",text:basePullText};
  if(params.has("moveType"))return {file:"Combined.ys",text:moveTypeText};
  if(params.has("pullContract"))return {file:"PullContract.ys",text:pullContractText};
  if(params.has("formatProbe"))return {file:"Formatting.ys",text:formatProbeText};
  if(params.has("scrollProbe"))return {file:"Scroll.ys",text:scrollProbeText};
  return {file:"Use.ys",text:yogNavigationText};
}
function YogNavigationEditor({ root }: { root: string }) {
  const fixture = scriptFixture();
  const path = root + "/src/" + fixture.file;
  const extensions = useMemo(() => [lspExtension(lspSession(workspaceLspHost, root, "yog-script"), path)], [root, path]);
  return <CodeEditor path={path} content={fixture.text} onChange={() => {}} language={yogScriptLanguage} extensions={extensions}
    onViewReady={exposeNavigationPoint} />;
}
function NavigationPanel() {
  const { project } = useProject();
  if (!project) return null;
  return new URLSearchParams(location.search).has("scriptNavigation") ? <YogNavigationEditor root={project.root} /> : <RustNavigationEditor root={project.root} />;
}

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
        <PlatformShell main={{ id: "fixture", title: new URLSearchParams(location.search).has("scriptNavigation") ? "src/" + scriptFixture().file : "src/lib.rs", component: location.search ? NavigationPanel : Panel }}
          toolWindows={{ bottom: [{ id: HIERARCHY_PANEL, title: "Hierarchy", component: HierarchyPanel }, { id: RENAME_PREVIEW_PANEL, title: "Preview Changes", component: RenamePreviewPanel }] }}
          defaultPinned={new URLSearchParams(location.search).has("hierarchyNavigation") ? { bottom: HIERARCHY_PANEL } : undefined}
          menu={<><HierarchyHost /><RenameHost /></>} />
      </OpenFilesContext.Provider>
    </ProjectProvider>
  </StateStoreProvider></ThemeProvider>,
);
