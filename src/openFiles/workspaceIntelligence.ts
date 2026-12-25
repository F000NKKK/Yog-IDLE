import { useMemo } from "react";
import { languageFor, lspExtension, useLspSession } from "substrate-platform-ui";
import { useProject, workspaceLspHost } from "../project/ProjectContext";
import { isScriptGeneratedArtifact, isWithin } from "../project/paths";

/** Selects a server from the host registry, independently of editor and debugger type. */
export function useWorkspaceIntelligence(path?: string) {
  const { project, languages } = useProject();
  const root = project?.root;
  const candidate = path && root && isWithin(path, root) && !isScriptGeneratedArtifact(path) ? languageFor(languages, path) : undefined;
  const id = candidate?.hasServer ? candidate.id : undefined;
  const session=useLspSession(workspaceLspHost,root,id);
  return useMemo(() => session && path
    ? [lspExtension(session, path, { shiftClick: true })]
    : undefined, [session,path]);
}
