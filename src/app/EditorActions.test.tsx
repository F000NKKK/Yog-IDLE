import { act } from "react";
import { createRoot } from "react-dom/client";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { expect, it, vi } from "vitest";
import { CodeEditor, getEditorView, LspSession, lspExtension, type LspHost, ThemeProvider, StateStoreProvider, localStorageStore, PlatformShell, HierarchyHost, HierarchyPanel, HIERARCHY_PANEL, languageIntelligence, useKeybinding } from "substrate-platform-ui";
import { useEditorActions, EditorKeybindings, EditMenu } from "./EditorActions";
import { yog } from "../host.generated";

const selected=vi.hoisted(()=>({tab:{id:"test",path:"",name:"",dirty:true}}));
vi.mock("../openFiles/OpenFilesContext",()=>({
  useActiveFileTab:()=>selected.tab,
  useOpenFiles:()=>({save:vi.fn(),saveAll:vi.fn(),hasDirty:true,closeTab:vi.fn()}),
}));
vi.mock("@tauri-apps/api/event",()=>({listen:vi.fn(async()=>()=>{}),emit:vi.fn(async()=>{})}));

it.each(["rs","ys"] as const)("enables manual %s Format Document on LSP startup and uses the server instead of the legacy formatter",async(ext)=>{
  const path="/w/code."+ext, source=ext==="rs"?"fn a(){}":"class A{}",formatted=ext==="rs"?"fn a() {}":"class A {}";
  selected.tab={id:"test",path,name:"code."+ext,dirty:true};
  const legacy=vi.fn();
  const cmd=yog.code.formatDocument;
  mockIPC(command=>{if(command===`plugin:${cmd.plugin}|${cmd.command}`)legacy();return false;});
  let capabilities!:(value:unknown)=>void;
  const start=vi.fn(()=>new Promise(done=>{capabilities=done;}));
  const requests:string[]=[];
  const noop=async()=>{};
  const host:LspHost={
    languages:async()=>[],start,request:async<T,>(_root:string,_lang:string,method:string)=>{
      requests.push(method);
      return (method==="textDocument/formatting"?[{range:{start:{line:0,character:0},end:{line:0,character:source.length}},newText:formatted}]:null) as T;
    },notify:noop,didOpen:noop,didChange:noop,didSave:noop,didClose:noop,stop:noop,onNotification:async()=>()=>{},onOutput:async()=>()=>{},
  };
  const extensions=[lspExtension(new LspSession(host,"/w",ext),path)];
  const parent=document.body.appendChild(document.createElement("div")),mount=createRoot(parent);
  let actions!:ReturnType<typeof useEditorActions>;
  function Probe(){actions=useEditorActions();return <CodeEditor path={path} content={source} onChange={()=>{}} extensions={extensions}/>;}
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  try{
    await act(async()=>mount.render(<ThemeProvider><StateStoreProvider store={localStorageStore}><Probe/></StateStoreProvider></ThemeProvider>));
    expect(actions.canFormat).toBe(false);
    await vi.waitFor(()=>expect(capabilities).toBeTypeOf("function"));
    await act(async()=>capabilities({documentFormattingProvider:true}));
    await vi.waitFor(()=>expect(actions.canFormat).toBe(true));
    await act(async()=>actions.format());
    expect(getEditorView(path)?.state.doc.toString()).toBe(formatted);
    expect(requests.filter(method=>method==="textDocument/formatting")).toHaveLength(1);
    expect(legacy).not.toHaveBeenCalled();
  }finally{await act(async()=>mount.unmount());parent.remove();vi.unstubAllGlobals();clearMocks();}
});

it("routes the shell's Call Hierarchy chord ahead of single Ctrl+T",async()=>{
  const path="/w/hierarchy.ys", source="class Probe {}";
  selected.tab={id:"test",path,name:"hierarchy.ys",dirty:true};
  mockIPC(()=>false);
  const search=vi.fn(), hierarchy=vi.fn((_input,direction:"callers"|"callees"|"subtypes"|"supertypes")=>({
    direction,current:()=>true,prepare:async()=>[],expand:async()=>[],
  }));
  const extensions=[languageIntelligence({hierarchy,supportsHierarchy:()=>true})];
  const parent=document.body.appendChild(document.createElement("div")),mount=createRoot(parent);
  function Probe(){return <CodeEditor path={path} content={source} onChange={()=>{}} extensions={extensions}/>;}
  function Commands(){
    const actions=useEditorActions();
    useKeybinding("Ctrl+T",search,{id:"test.codeSearch"});
    return <><HierarchyHost/><EditorKeybindings actions={actions}/><EditMenu actions={actions}/></>;
  }
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  try{
    await act(async()=>mount.render(<ThemeProvider><StateStoreProvider store={localStorageStore}>
      <PlatformShell main={{id:"main",title:"Editor",component:Probe}} toolWindows={{bottom:[{id:HIERARCHY_PANEL,title:"Hierarchy",component:HierarchyPanel}]}}
        menu={<Commands/>}/>
    </StateStoreProvider></ThemeProvider>));
    const editor=getEditorView(path)!;
    editor.dispatch({selection:{anchor:6}});
    await act(async()=>{
      for(const key of ["k","t"])editor.contentDOM.dispatchEvent(new KeyboardEvent("keydown",{key,ctrlKey:true,bubbles:true,cancelable:true}));
    });
    expect(search).not.toHaveBeenCalled();
    expect(hierarchy).toHaveBeenLastCalledWith(expect.objectContaining({offset:6}),"callers");
    await act(async()=>editor.contentDOM.dispatchEvent(new KeyboardEvent("keydown",{key:"t",ctrlKey:true,bubbles:true,cancelable:true})));
    expect(search).toHaveBeenCalledOnce();
  }finally{await act(async()=>mount.unmount());parent.remove();vi.unstubAllGlobals();clearMocks();}
});
