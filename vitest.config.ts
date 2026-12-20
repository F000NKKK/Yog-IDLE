import { defineConfig } from "vitest/config";
import { editorDedupe, substrateData } from "./substrate.paths.ts";

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { preserveSymlinks: true, dedupe: editorDedupe, alias: { "substrate-data": substrateData } },
  test: {
    environment: "happy-dom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test/cliService.ts"],
    benchmark: { include: ["src/**/*.bench.{ts,tsx}"] },
  },
});
