import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getDiagnostics } from "substrate-platform-ui";
import { cli, ServiceError } from "./cli";
import { serveMethod } from "../data/yogIds.generated";
import { dataProblem } from "../data/yogDataBinary.generated";
import { pathText } from "../diagnostics/yogDiagnostic";

describe("the CLI service's errors", () => {
  it("come typed, and stay in the Error List until the call succeeds", async () => {
    const failed = await cli(serveMethod.DATA_PARSE, { text: "{ a: }" }).catch((e: unknown) => e);
    expect(failed).toBeInstanceOf(ServiceError);
    const e = failed as ServiceError;
    expect(e.method).toBe(serveMethod.DATA_PARSE);
    expect(e.problems[0].line).toBe(1);
    expect(e.message).toMatch(/^1:/);
    expect(e.problems[0].code).toBe(dataProblem.SYNTAX);
    const ours = () => getDiagnostics().filter((d) => d.tool?.endsWith(serveMethod.DATA_PARSE));
    expect(ours().some((d) => d.code === dataProblem.SYNTAX && d.line === 1)).toBe(true);
    await cli(serveMethod.DATA_PARSE, { text: "{ a: 1 }" });
    expect(ours()).toEqual([]);
  });

  it("say which parameter is wrong", async () => {
    const e = (await cli(serveMethod.CONTENT_TEXTURE, { path: "/nowhere/a.yblock", texture: "@item:stick" }).catch((x: unknown) => x)) as ServiceError;
    expect(pathText(e.problems[0].path ?? [])).toBe("texture");
    expect(e.problems[0].code).toBe(dataProblem.WRONG_KIND);
    expect(e.file).toBe("/nowhere/a.yblock");
  });
});

// Exercise the same producer/consumer pair as TextureEditor, including the
// TypeScript SDAT codec and a real yog serve process (not a mocked response).
describe("texture editor service", () => {
  it("opens the texture ID returned by the CLI without double escaping", async () => {
    const project = await mkdtemp(join(tmpdir(), "yog-texture-editor-"));
    try {
      await writeFile(join(project, "yog.toml"), '[mod]\nid = "texture-probe"\n');
      await mkdir(join(project, "content"));
      const block = join(project, "content", "ruby.yblock");
      await writeFile(block, "{}");
      const texture = "@texture:texture-probe:block/ruby";
      await cli(serveMethod.CONTENT_SAVE_TEXTURE, {
        path: block,
        texture,
        png: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgZGL+DwABFAEG1rmmRQAAAABJRU5ErkJggg==",
      });
      const path = join(project, "resources", "block", "ruby.ytexture");
      const original = await readFile(path);
      const id = await cli<string>(serveMethod.TEXTURE_FILE_ID, { path });
      expect(id).toBe(texture);
      const loaded = await cli<{ url: string; writable: boolean }>(serveMethod.CONTENT_TEXTURE, { path, texture: id });
      expect(loaded.url).toMatch(/^data:image\/png;base64,/);
      expect(loaded.writable).toBe(true);
      const choices = await cli<{ value: string }[]>(serveMethod.CONTENT_TEXTURES, { path });
      expect(choices.some((choice) => choice.value === id)).toBe(true);
      expect(await readFile(path)).toEqual(original);
      expect(getDiagnostics().filter((d) => d.tool?.endsWith(serveMethod.CONTENT_TEXTURE) && d.file === path)).toEqual([]);
    } finally {
      await rm(project, { recursive: true, force: true });
    }
  });

  // The reviewed real project is mandatory in CI; local runs may omit it.
  const realProject = process.env.YOG_TEST_TEXTURE_PROJECT;
  if (process.env.YOG_REQUIRE_CLI && !realProject) {
    throw new Error("Missing real texture project (YOG_TEST_TEXTURE_PROJECT)");
  }
  it.skipIf(!realProject)("opens all authored textures in the supplied project", async () => {
    const resources = join(realProject!, "resources");
    const files = (await readdir(resources, { recursive: true, withFileTypes: true }))
      .filter((entry) => entry.isFile() && entry.name.endsWith(".ytexture"))
      .map((entry) => join(entry.parentPath, entry.name));
    expect(files.length).toBeGreaterThan(0);
    if (process.env.YOG_REQUIRE_CLI) {
      expect(files).toContain(join(resources, "block", "alu_side_diamond.ytexture"));
      expect(files).toContain(join(resources, "item", "blueprint.ytexture"));
    }
    for (const path of files) {
      const original = await readFile(path);
      const id = await cli<string>(serveMethod.TEXTURE_FILE_ID, { path });
      expect(id).toMatch(/^@texture:/);
      const loaded = await cli<{ url: string; writable: boolean }>(
        serveMethod.CONTENT_TEXTURE, { path, texture: id },
      );
      expect(loaded.url).toMatch(/^data:image\/png;base64,/);
      expect(loaded.writable).toBe(true);
      expect(await readFile(path)).toEqual(original);
      expect(getDiagnostics().filter((d) => d.tool?.endsWith(serveMethod.CONTENT_TEXTURE) && d.file === path)).toEqual([]);
    }
    console.info(`Opened ${files.length} authored textures using the IDLE binary client`);
  }, 30_000);
});
