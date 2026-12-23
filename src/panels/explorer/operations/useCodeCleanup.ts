import { useEffect, useRef } from "react";
import { previewWorkspaceCleanup, reportError, t, useTheme, type DirEntry } from "substrate-platform-ui";
import { useProject, workspaceLspHost } from "../../../project/ProjectContext";
import { files } from "../../../project/files";

/** Project items are enumerated by the same ignore-aware host walker as
 * Solution Explorer, not by the visible tree or open document tabs. */
export function cleanupPaths(root:string, entries:readonly DirEntry[]):string[]{
  const base=root.replace(/\\/g,"/").replace(/\/$/,"");
  return entries.filter(entry=>{
    if(entry.kind!=="file")return false;
    const path=entry.path.replace(/\\/g,"/");
    if(!path.startsWith(base+"/"))return false;
    const parts=path.slice(base.length+1).split("/");
    return parts.every(part=>part&&!part.startsWith(".")&&!["target","obj","bin","vendor","node_modules"].includes(part.toLowerCase()))
      && !/\.g\.(rs|ys)$/i.test(path);
  }).map(entry=>entry.path);
}

export function useCodeCleanup(){
  const {project,languages,languageServersEnabled}=useProject();
  const {editorColors,editorPreferences}=useTheme();
  const live=useRef({project,languages,languageServersEnabled});
  live.current={project,languages,languageServersEnabled};
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  async function cleanup(){
    if(!project||!languageServersEnabled)return;
    const current=()=>mounted.current&&live.current.project?.root===project.root&&live.current.languageServersEnabled&&live.current.languages===languages;
    try{
      const paths=cleanupPaths(project.root,await files.projectItems(project.root));
      if(!current())return;
      if(!previewWorkspaceCleanup(workspaceLspHost,project.root,languages,paths,project.name,t("Code Cleanup"),current,t("No code cleanup changes."),{colors:editorColors,tabSize:editorPreferences.tabSize}))
        throw new Error(t("Code Cleanup is unavailable."));
    }catch(error){reportError(t("Code Cleanup failed: {error}",{error:String(error)}));}
  }
  return {cleanup,canCleanup:languageServersEnabled&&languages.some(language=>language.hasServer)};
}
