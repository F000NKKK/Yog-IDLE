// Bridge LSP JSON-RPC over the real subprocess's standard IO.
// The browser fixture does not launch a native Tauri app.
import { spawn } from "node:child_process";
import { once } from "node:events";

export class LspBridge {
  #next = 0;
  #waiting = new Map();
  #buffer = Buffer.alloc(0);
  constructor(command, args, options) {
    this.process = spawn(command, args, { ...options, stdio: ["pipe", "pipe", "pipe"] });
    this.stderr = "";
    this.process.stderr.on("data", bytes => { this.stderr = (this.stderr + bytes.toString()).slice(-12000); });
    this.process.stdout.on("data", bytes => this.#read(bytes));
    this.process.on("error", err => this.#fail(err));
    this.process.stdin.on("error", err => this.#fail(err));
    this.process.on("exit", (code, signal) => this.#fail(new Error(`LSP exited ${code ?? signal}\n${this.stderr}`)));
  }
  #fail(error) {
    for (const { reject, timer } of this.#waiting.values()) { clearTimeout(timer); reject(error); }
    this.#waiting.clear();
  }
  #read(bytes) {
    this.#buffer = Buffer.concat([this.#buffer, bytes]);
    while (true) {
      const split = this.#buffer.indexOf("\r\n\r\n");
      if (split < 0) return;
      const match = /content-length:\s*(\d+)/i.exec(this.#buffer.subarray(0, split).toString("ascii"));
      if (!match) { this.#fail(new Error("invalid LSP frame")); this.process.kill(); return; }
      const end = split + 4 + Number(match[1]);
      if (this.#buffer.length < end) return;
      let message;
      try { message = JSON.parse(this.#buffer.subarray(split + 4, end).toString("utf8")); }
      catch (error) { this.#fail(error); this.process.kill(); return; }
      this.#buffer = this.#buffer.subarray(end);
      if (message.method && message.id !== undefined) {
        const result = message.method === "workspace/configuration" ? (message.params?.items ?? []).map(() => null) : null;
        this.#send({ id: message.id, result });
        if (/^workspace\/(semanticTokens|inlayHint|codeLens)\/refresh$/.test(message.method)) this.onNotification?.(message);
      } else if (message.id !== undefined) {
        const waiter = this.#waiting.get(message.id);
        if (!waiter) continue;
        this.#waiting.delete(message.id);
        clearTimeout(waiter.timer);
        if (message.error) waiter.reject(new Error(JSON.stringify(message.error)));
        else waiter.resolve(message.result);
      } else if (message.method) {
        this.onNotification?.(message);
      }
    }
  }
  #send(message) {
    const payload = Buffer.from(JSON.stringify({ jsonrpc: "2.0", ...message }), "utf8");
    this.process.stdin.write(Buffer.concat([Buffer.from(`Content-Length: ${payload.length}\r\n\r\n`), payload]));
  }
  notify(method, params = {}) { this.#send({ method, params }); }
  request(method, params = {}) {
    const id = ++this.#next;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#waiting.delete(id);
        reject(new Error(`${method} timed out\n${this.stderr}`));
      }, 45000);
      this.#waiting.set(id, { resolve, reject, timer });
      this.#send({ id, method, params });
    });
  }
  async close() {
    if (this.process.exitCode !== null || this.process.signalCode !== null) return;
    const deadline = setTimeout(() => this.process.kill(), 5000);
    try {
      await this.request("shutdown");
      this.notify("exit");
      this.process.stdin.end();
      if (this.process.exitCode === null && this.process.signalCode === null) await once(this.process, "exit");
    } catch { this.process.kill(); }
    finally { clearTimeout(deadline); }
  }
}
