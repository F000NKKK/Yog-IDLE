import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { EditorView } from "@codemirror/view";
import { expect, it, vi } from "vitest";
import { CodeEditor, ThemeProvider, lspExtension, lspSession, stopLspSessions, uriFromPath, type LspHost } from "substrate-platform-ui";
import { yogScriptLanguage } from "@yog/script-language";

function stdio(executable: string, root: string) {
  let process: ChildProcessWithoutNullStreams | undefined, bytes = Buffer.alloc(0), sequence = 0;
  const calls: string[] = [];
  const pending = new Map<number, { resolve(value: unknown): void; reject(reason: unknown): void }>();
  const send = (message: object) => {
    const payload = Buffer.from(JSON.stringify({ jsonrpc: "2.0", ...message }));
    process!.stdin.write(Buffer.concat([Buffer.from(`Content-Length: ${payload.length}\r\n\r\n`), payload]));
  };
  const request = <T,>(method: string, params: unknown): Promise<T> => new Promise((resolve, reject) => {
    const id = ++sequence;
    calls.push(method);
    pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
    send({ id, method, params });
  });
  const notify = (method: string, params: unknown) => send({ method, params });
  const host: LspHost = {
    languages: async () => [{ id: "yog-script", extensions: ["ys"], fileNames: [], hasServer: true }],
    start: async () => {
      process = spawn(executable, [], { cwd: root });
      process.stderr.resume();
      process.on("exit", () => { for (const entry of pending.values()) entry.reject(Error("Server exited")); });
      process.stdout.on("data", chunk => {
        bytes = Buffer.concat([bytes, chunk]);
        while (true) {
          const end = bytes.indexOf("\r\n\r\n");
          if (end < 0) return;
          const size = Number(/Content-Length:\s*(\d+)/i.exec(bytes.subarray(0, end).toString())?.[1]);
          if (!Number.isFinite(size) || bytes.length < end + 4 + size) return;
          const message = JSON.parse(bytes.subarray(end + 4, end + 4 + size).toString());
          bytes = bytes.subarray(end + 4 + size);
          if (message.method && message.id !== undefined) send({ id: message.id, result: message.method === "workspace/configuration" ? message.params.items.map(() => null) : null });
          else if (message.id !== undefined) {
            const entry = pending.get(message.id);
            pending.delete(message.id);
            if (message.error) entry?.reject(Error(JSON.stringify(message.error))); else entry?.resolve(message.result);
          }
        }
      });
      const initialized = await request<{ capabilities: unknown }>("initialize", {
        processId: null, rootUri: uriFromPath(root), workspaceFolders: [{ uri: uriFromPath(root), name: "fixture" }], capabilities: {},
      });
      notify("initialized", {});
      expect(initialized.capabilities).toMatchObject({ documentOnTypeFormattingProvider: { firstTriggerCharacter: "}" } });
      return initialized.capabilities;
    },
    request: <T,>(_r: string, _l: string, method: string, params: unknown) => request<T>(method, params),
    notify: async (_r, _l, method, params) => notify(method, params),
    didOpen: async (_r, _l, path, version, text) => { calls.push("didOpen"); notify("textDocument/didOpen", { textDocument: { uri: uriFromPath(path), languageId: "yog-script", version, text } }); },
    didChange: async (_r, _l, path, version, text) => { calls.push("didChange"); notify("textDocument/didChange", { textDocument: { uri: uriFromPath(path), version }, contentChanges: [{ text }] }); },
    didSave: async () => {}, didClose: async (_r, _l, path) => notify("textDocument/didClose", { textDocument: { uri: uriFromPath(path) } }),
    stop: async () => { if (process && !process.killed) process.kill(); },
    onNotification: async () => () => {}, onOutput: async () => () => {},
  };
  return { host, calls };
}

it.skipIf(!process.env.YOG_SCRIPT_ANALYZER)("autoformats only the typed close brace with the real Yog Script grammar, CodeEditor and standalone server", async () => {
  const directory = await mkdtemp(join(tmpdir(), "ys-brace-editor-"));
  const file = join(directory, "fixture.ys");
  const source = 'mod M {void F(){if(true){string s="💡}"; /* } */ i32 X=1i32 Y=2;}i32 Z=3;}';
  await writeFile(file, source);
  const { host, calls } = stdio(process.env.YOG_SCRIPT_ANALYZER!, directory);
  const session = lspSession(host, directory, "yog-script");
  const parent = document.body.appendChild(document.createElement("div"));
  const root = createRoot(parent);
  let view!: EditorView;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  try {
    await act(async () => root.render(<ThemeProvider><CodeEditor path={file} content={source} onChange={() => {}} language={yogScriptLanguage}
      extensions={[lspExtension(session, file)]} onViewReady={value => { view = value; }} /></ThemeProvider>));
    await session.start();
    await vi.waitFor(() => expect(calls).toContain("didOpen"));
    const type = (text: string, from: number) => {
      view.dispatch({ selection: { anchor: from } });
      view.dispatch({ changes: { from, insert: text }, selection: { anchor: from + text.length }, userEvent: "input.type" });
    };
    const pause = async () => { await new Promise(resolve => setTimeout(resolve, 130)); };
    // These are actual input transactions in the live CodeEditor. They do
    // not cause LSP formatting even when a closing-brace character is typed
    // inside a comment or string.
    const stringPos = view.state.doc.toString().indexOf("💡") + "💡".length;
    type("}", stringPos);
    await pause();
    const commentPos = view.state.doc.toString().indexOf("/* ") + 3;
    type("}", commentPos);
    await pause();
    const statementEnd = view.state.doc.toString().indexOf("i32 X=1") + "i32 X=1".length;
    type(";", statementEnd);
    await pause();
    type("\n", view.state.selection.main.head);
    await pause();
    expect(calls.filter(method => method.includes("Formatting"))).toEqual([]);

    const close = view.state.selection.main.head;
    type("}", close);
    await vi.waitFor(() => expect(view.state.doc.toString()).toContain("i32 X = 1;"), { timeout: 5000 });
    const text = view.state.doc.toString();
    expect(text).toContain("i32 Y=2;}i32 Z=3;}");
    expect(text).toContain('string s = "💡}}"');
    expect(text).toContain("/* }} */");
    expect(calls.filter(method => method.includes("Formatting"))).toEqual(["textDocument/onTypeFormatting"]);
    expect(calls.indexOf("didChange")).toBeLessThan(calls.indexOf("textDocument/onTypeFormatting"));
  } finally {
    await act(async () => root.unmount());
    parent.remove();
    await stopLspSessions(directory);
    await rm(directory, { recursive: true, force: true });
    vi.unstubAllGlobals();
  }
}, 20_000);
