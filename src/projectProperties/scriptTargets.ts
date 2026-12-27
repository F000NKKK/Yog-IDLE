import { invokeCommand, t } from "substrate-platform-ui";
import { file, formats, project, scriptManifest, scriptTarget } from "../data/yogIds.generated";
import { yog } from "../host.generated";

export type ScriptTarget = typeof scriptTarget[keyof typeof scriptTarget];
export interface ScriptTargetSelection {
  projectDefault: ScriptTarget;
  overrideTarget: ScriptTarget | null;
}

/** Values come from the compiler's generated catalog, not the UI labels. */
export const SCRIPT_TARGET_OPTIONS = ["", ...Object.values(scriptTarget)];

export function scriptTargetLabel(value: string): string {
  switch (value) {
    case scriptTarget.JVM: return t("Java");
    case scriptTarget.RUST: return t("Rust");
    case scriptTarget.SHARED: return t("Shared");
    default: return value;
  }
}

export function targetOptionLabel(value: string, selection: ScriptTargetSelection, isFile: boolean): string {
  return value ? scriptTargetLabel(value) : t("Default ({target})", {
    target: scriptTargetLabel(isFile ? selection.projectDefault : scriptManifest.DEFAULT_TARGET),
  });
}

/** Preserve project-relative authored-source semantics; the backend also checks the real path. */
export function isAuthoredScript(root: string, path: string): boolean {
  const norm = (value: string) => value.replace(/\\/g, "/").replace(/\/+$/, "");
  const base = norm(root);
  const source = norm(path);
  const prefix = `${base}/${project.SRC}/`;
  const windows = /^[a-z]:\//i.test(base) || base.startsWith("//");
  if (!(windows ? source.toLowerCase().startsWith(prefix.toLowerCase()) : source.startsWith(prefix))) return false;
  const relative = source.slice(prefix.length);
  return relative.endsWith(`.${formats.script.ext}`) && !relative.split("/").some(part => !part || part === "." || part === ".." || part.includes(":"));
}

export function manifestPath(root: string): string {
  return `${root.replace(/[/\\]+$/, "")}/${file.MANIFEST}`;
}

export const scriptTargets = {
  read: (projectRoot: string, path: string | null) => invokeCommand<ScriptTargetSelection>(yog.project.scriptTargetRead, { projectRoot, path }),
  set: (projectRoot: string, path: string | null, target: string) => invokeCommand<ScriptTargetSelection>(yog.project.scriptTargetSet, { projectRoot, path, target: target || null }),
};

/** A file operation must not overwrite an open, unsaved manifest. */
export function assertTargetPathChange(paths: readonly string[], tabs: readonly { path: string; dirty: boolean }[], isDirectory = true): void {
  const norm = (value: string) => value.replace(/\\/g, "/").replace(/\/+$/, "");
  for (const tab of tabs) {
    if (!tab.dirty) continue;
    const manifest = norm(tab.path);
    const windows = /^[a-z]:\//i.test(manifest) || manifest.startsWith("//");
    const normalize = (value: string) => windows ? norm(value).toLowerCase() : norm(value);
    const suffix = normalize(`/${file.MANIFEST}`);
    const match = normalize(manifest);
    if (!match.endsWith(suffix)) continue;
    const src = match.slice(0, -suffix.length) + "/" + normalize(project.SRC);
    if (paths.some(path => (isDirectory || normalize(path).endsWith(`.${formats.script.ext}`)) && (normalize(path) === src || normalize(path).startsWith(src + "/")))) {
      throw new Error(t("yog.toml has unsaved changes in the editor — save or discard them first."));
    }
  }
}
