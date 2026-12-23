import { expect,it } from "vitest";
import { cleanupPaths } from "./useCodeCleanup";
it("cleans only authored files enumerated inside the project, even in Show All Files mode",()=>{
  const root="/work/project";
  const names=["src/main.rs","src/View.ys","src/Views/Screen.yui","target/lib.rs","obj/Generated.ys","src/Foo.g.rs","src/.hidden/Hidden.ys","vendor/foreign.rs","node_modules/package/source.ys","bin/out.rs"];
  const entries=names.map(name=>({name,path:root+"/"+name,kind:"file" as const}));
  expect(cleanupPaths(root,[...entries,{name:"other.rs",path:"/work/project-sibling/other.rs",kind:"file"}, {name:"src",path:root+"/src",kind:"dir"}])).toEqual(names.slice(0,3).map(name=>root+"/"+name));
});
