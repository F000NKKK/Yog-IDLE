import { useMemo } from "react";
import { languageFor, lspExtension, lspSession } from "substrate-platform-ui";
import { useProject, workspaceLspHost } from "../project/ProjectContext";
import { isWithin } from "../project/paths";

/** Selects a server from the host registry, independently of editor and debugger type. */
export function useWorkspaceIntelligence(path?: string) {
  const { project, languages } = useProject();
  const root = project?.root;
  const candidate = path && root && isWithin(path, root) ? languageFor(languages, path) : undefined;
  const id = candidate?.hasServer ? candidate.id : undefined;
  return useMemo(() => root && path && id
    ? [lspExtension(lspSession(workspaceLspHost, root, id), path, { shiftClick: true })]
    : undefined, [root, path, id]);
}
