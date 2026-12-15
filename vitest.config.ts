import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@patchproof\/(.+)$/,
        replacement: fileURLToPath(
          new URL("./packages/$1/src/index.ts", import.meta.url),
        ).replaceAll("\\", "/"),
      },
    ],
  },
  test: {
    include: ["packages/*/test/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    coverage: {
      provider: "v8",
      thresholds: { lines: 80, statements: 78, branches: 67, functions: 80 },
      include: ["packages/*/src/**/*.ts"],
      reporter: ["text", "json-summary"],
    },
  },
});
