import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { clearDiagnostics, getDiagnostics } from "substrate-platform-ui";
import { severity, type Diagnostic as YogDiagnostic } from "../data/yogDataBinary.generated";
import type { FileTab } from "../openFiles/openFilesValue";
import { cli, ServiceError } from "../toolchain/cli";
import { setSavedFileDiagnostics } from "./buildDiagnostics";
import { useLiveChecks } from "./liveCheck";

vi.mock("../app/events", async original => ({
  ...(await original<typeof import("../app/events")>()),
  listenTo: () => Promise.resolve(()=>{}),
}));
vi.mock("../toolchain/cli", async original => ({ ...(await original<typeof import("../toolchain/cli")>()), cli:vi.fn() }));

// Use a binary Yog Data format, not a text-only .yui screen.
const PATH="/p/src/editor.yitem";
const problem=(message:string):YogDiagnostic=>({severity:severity.ERROR,code:"TEST",message,file:PATH,line:1,col:1});
const tab=(content:string)=>({path:PATH,content,textLoaded:true,contentVersion:1} as FileTab);
const messages=()=>getDiagnostics().filter(d=>d.file===PATH).map(d=>d.message);

function Harness({tabs}:{tabs:readonly FileTab[]}) {useLiveChecks(tabs);return null;}

afterEach(()=>{ vi.useRealTimers(); vi.clearAllMocks(); clearDiagnostics(()=>true); });

it("keeps the active buffer authoritative and ignores late CLI failures after newer success",async()=>{
  vi.useFakeTimers();
  (globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
  const pending: {resolve:(value:unknown)=>void;reject:(reason:unknown)=>void}[]=[];
  vi.mocked(cli).mockImplementation(<T,>()=>new Promise<T>((resolve,reject)=>pending.push({resolve:value=>resolve(value as T),reject})));
  const parent=document.createElement("div"),root=createRoot(parent);
  try{
    await act(async()=>root.render(createElement(Harness,{tabs:[tab("invalid")]})));
    await act(async()=>vi.advanceTimersByTimeAsync(1));
    expect(pending).toHaveLength(1);
    setSavedFileDiagnostics(PATH,"/p",[problem("saved old error")]);
    expect(messages()).toEqual([]);
    await act(async()=>root.render(createElement(Harness,{tabs:[tab("valid")]})));
    await act(async()=>vi.advanceTimersByTimeAsync(301));
    expect(pending).toHaveLength(2);
    await act(async()=>pending[1].resolve({problems:[]}));
    await act(async()=>pending[0].reject(new ServiceError("source.check","old failure",[problem("old failure")],PATH)));
    expect(messages()).toEqual([]);
    expect(vi.mocked(cli).mock.calls.every(call=>call[2]?.reportDiagnostics===false)).toBe(true);
    // Close and reopen with identical text: the old request must not be accepted.
    await act(async()=>root.render(createElement(Harness,{tabs:[tab("new")]})));
    await act(async()=>vi.advanceTimersByTimeAsync(301));
    await act(async()=>root.render(createElement(Harness,{tabs:[]})));
    await act(async()=>root.render(createElement(Harness,{tabs:[tab("new")]})));
    await act(async()=>vi.advanceTimersByTimeAsync(1));
    expect(pending).toHaveLength(4);
    await act(async()=>pending[3].resolve({problems:[]}));
    await act(async()=>pending[2].resolve({problems:[problem("stale reopened error")]}));
    expect(messages()).toEqual([]);
  } finally {await act(async()=>root.unmount());}
});
