// Live analysis: each open Yog-format file checked by the CLI as it's
// edited — its syntax and everything its format finds — the Error List and
// the editor's squiggles kept to the text as it is now, not as last saved.

import { useEffect, useRef, useState } from "react";
import { setDiagnostics, type Diagnostic } from "substrate-platform-ui";
import { cli, problemDiagnostics, serviceTool, ServiceError, type ServiceProblem } from "../toolchain/cli";
import { requestProblem, serveMethod } from "../data/yogIds.generated";
import { severity } from "../data/yogDataBinary.generated";
import { isDataFile } from "../project/files";
import { EVENT, listenAll, listenTo } from "../app/events";
import type { FileTab } from "../openFiles/openFilesValue";

/** How long typing pauses before the file is checked again, ms. */
export const LIVE_CHECK_DELAY_MS = 300;

const checkSet = (path: string) => `check:${path}`;
/** The files whose text has problems now. */
const failing = new Set<string>();
const active = new Set<string>();
export function hasActiveLiveCheck(path: string): boolean { return active.has(path); }

/** Whether the file at `path`, as edited, has problems — what a check on save would find again. */
export function hasLiveProblems(path: string): boolean {
  return failing.has(path);
}

function show(path: string, diagnostics: readonly Diagnostic[]) {
  if (diagnostics.length > 0) failing.add(path);
  else failing.delete(path);
  setDiagnostics(checkSet(path), diagnostics);
  // The editor's current revision owns live diagnostics while it is open.
  setDiagnostics(`live:${path}`, []);
}

/**
 * Checks every open Yog-format file whenever its text changes (once typing
 * pauses), at once when it opens or is read again from disk, and all of
 * them after a build (what they refer to may have changed); a closed
 * file's problems go.
 */
export function useLiveChecks(tabs: readonly FileTab[]): void {
  // What was last sent per file — its text, the read of it, the build
  // after which — an answer to an older one is dropped.
  const sent = useRef(new Map<string, { key: string }>());
  const timers = useRef(new Map<string, number>());
  const [builds, setBuilds] = useState(0);
  useEffect(() => {
    const built = () => setBuilds((n) => n + 1);
    return listenAll([listenTo(EVENT.workflowExit, built), listenTo(EVENT.hotReload, (e) => e.stage === "done" && built())]);
  }, []);
  useEffect(() => {
    const open = new Set<string>();
    for (const { path, content, textLoaded, contentVersion } of tabs) {
      if (!textLoaded || !isDataFile(path)) continue;
      open.add(path);
      active.add(path);
      const key = `${builds}:${contentVersion}:${content}`;
      const last = sent.current.get(path);
      if (last?.key === key) continue;
      // Typed: checked once typing pauses; opened, read again or built: at once.
      const typed = last !== undefined && last.key.startsWith(`${builds}:${contentVersion}:`);
      const ticket = { key };
      sent.current.set(path, ticket);
      show(path, []);
      window.clearTimeout(timers.current.get(path));
      const run = () => {
        timers.current.delete(path);
        cli<{ problems: ServiceProblem[] }>(serveMethod.SOURCE_CHECK, { path, text: content }, { reportDiagnostics: false }).then(
          ({ problems }) => {
            if (sent.current.get(path) !== ticket) return;
            const diagnostics = problemDiagnostics(problems, serviceTool(serveMethod.SOURCE_CHECK), path);
            show(path, diagnostics);
          },
          error => {
            if (sent.current.get(path) !== ticket) return;
            const problems = error instanceof ServiceError && error.problems.length ? error.problems : [{ severity: severity.ERROR, code: requestProblem.FAILED, message: error instanceof Error ? error.message : String(error) }];
            show(path, problemDiagnostics(problems, serviceTool(serveMethod.SOURCE_CHECK), path));
          },
        );
      };
      timers.current.set(path, window.setTimeout(run, typed ? LIVE_CHECK_DELAY_MS : 0));
    }
    for (const path of [...sent.current.keys()]) {
      if (open.has(path)) continue;
      sent.current.delete(path);
      active.delete(path);
      window.clearTimeout(timers.current.get(path));
      timers.current.delete(path);
      show(path, []);
    }
  }, [tabs, builds]);
  useEffect(() => () => {
    for (const [path, timer] of timers.current) { window.clearTimeout(timer); active.delete(path); }
    for (const path of sent.current.keys()) { active.delete(path); show(path, []); }
    timers.current.clear(); sent.current.clear();
  }, []);
}
