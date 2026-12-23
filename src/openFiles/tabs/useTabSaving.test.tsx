import { act, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CodeEditor, getEditorView, languageIntelligence, StateStoreProvider, localStorageStore, ThemeProvider } from "substrate-platform-ui";
import type { LanguageIntelligenceProvider } from "substrate-platform-ui";
import type { FileTab } from "../openFilesValue";
import { useTabSaving } from "./useTabSaving";
import type { OpenTabs } from "./useOpenTabs";

const write=vi.hoisted(()=>vi.fn(async(_path:string,_contents:string)=>{}));
vi.mock("../../project/files",()=>({files:{write}}));
vi.mock("../../lang/designResources",()=>({invalidateDesignResources:vi.fn()}));
vi.mock("./tabViews",()=>({regenerateScreen:vi.fn()}));

it.each(["rs","ys"] as const)("formats a changed %s buffer once before simultaneous saves",async(ext)=>{
  const path="/w/code."+ext, source="fn a(){}", formatted="fn a() {}";
  let release!:(value:readonly {from:number;to:number;insert:string}[])=>void;
  const format=vi.fn<NonNullable<LanguageIntelligenceProvider["format"]>>(()=>new Promise(done=>{release=done;}));
  const extensions=[languageIntelligence({format})];
  const initial:FileTab={id:"test",path,name:"code."+ext,content:source,diskContent:"",dirty:true,sideDirty:false,contentVersion:0,missing:false,textLoaded:true,pinned:false};
  const parent=document.body.appendChild(document.createElement("div")),mount=createRoot(parent);
  let saving!:ReturnType<typeof useTabSaving>,current!:FileTab;
  function Probe(){
    const [tabs,setTabs]=useState([initial]),tabsRef=useRef(tabs);
    tabsRef.current=tabs;current=tabs[0];
    saving=useTabSaving({tabs,setTabs,tabsRef} as OpenTabs);
    return <CodeEditor path={path} content={current.content} onChange={text=>saving.updateContent("test",text)} extensions={extensions}/>;
  }
  write.mockClear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  try{
    await act(async()=>mount.render(<ThemeProvider><StateStoreProvider store={localStorageStore}><Probe/></StateStoreProvider></ThemeProvider>));
    let first!:Promise<boolean>,second!:Promise<boolean>;
    await act(async()=>{first=saving.save("test");second=saving.save("test");});
    expect(first).toBe(second);
    expect(format).toHaveBeenCalledTimes(1);
    expect(write).not.toHaveBeenCalled();
    await act(async()=>{release([{from:0,to:source.length,insert:formatted}]);expect(await first).toBe(true);});
    expect(write).toHaveBeenCalledExactlyOnceWith(path,formatted);
    expect(current.content).toBe(formatted);
    expect(current.dirty).toBe(false);
  }finally{
    await act(async()=>mount.unmount());parent.remove();vi.unstubAllGlobals();
  }
});

it("does not save or overwrite a buffer edited during asynchronous formatting",async()=>{
  const path="/w/stale.ys",source="class A{}";
  let release!:(value:readonly {from:number;to:number;insert:string}[])=>void;
  const extensions=[languageIntelligence({format:()=>new Promise(done=>{release=done;})})];
  const initial:FileTab={id:"test",path,name:"stale.ys",content:source,diskContent:"",dirty:true,sideDirty:false,contentVersion:0,missing:false,textLoaded:true,pinned:false};
  const parent=document.body.appendChild(document.createElement("div")),mount=createRoot(parent);
  let saving!:ReturnType<typeof useTabSaving>,current!:FileTab;
  function Probe(){
    const [tabs,setTabs]=useState([initial]),tabsRef=useRef(tabs);
    tabsRef.current=tabs;current=tabs[0];
    saving=useTabSaving({tabs,setTabs,tabsRef} as OpenTabs);
    return <CodeEditor path={path} content={current.content} onChange={text=>saving.updateContent("test",text)} extensions={extensions}/>;
  }
  write.mockClear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  try{
    await act(async()=>mount.render(<ThemeProvider><StateStoreProvider store={localStorageStore}><Probe/></StateStoreProvider></ThemeProvider>));
    let pending!:Promise<boolean>;
    await act(async()=>{pending=saving.save("test");});
    await act(async()=>getEditorView(path)!.dispatch({changes:{from:source.length,insert:" // unsaved"}}));
    await act(async()=>{release([{from:0,to:source.length,insert:"class A {}"}]);expect(await pending).toBe(false);});
    expect(write).not.toHaveBeenCalled();
    expect(current.content).toBe(source+" // unsaved");
    expect(current.dirty).toBe(true);
  }finally{
    await act(async()=>mount.unmount());parent.remove();vi.unstubAllGlobals();
  }
});
