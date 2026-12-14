import { expect, it } from "vitest";
import { PythonAdapter } from "../src/index.js";

it("uses nested Python metadata, helpers and source from the selected snapshot", async () => {
  const files = new Map([
    ["app/pyproject.toml", "[project.optional-dependencies]\ntests = ['pytest']\n"],
    ["app/test_cart.py", "\nclass TestCart:\n    def test_tax(self):\n        assert True\n"],
    ["app/support/fixture.py", "# fixture"],
    ["other/support/fixture.py", "# unrelated"],
  ]);
  const snapshot = {
    files: new Set(files.keys()),
    readFile: async (path: string) => files.get(path)!,
  };
  const context = {
    repositoryRoot: process.cwd(),
    projectRoot: "app",
    snapshot,
    configuration: { include: [], exclude: [], support: ["support/**"] },
  };
  const adapter = new PythonAdapter({
    executable: process.execPath,
    argsPrefix: [],
    display: "bootstrap",
  });
  const diff = {
    baseSha: "base",
    headSha: "head",
    entries: [...files.keys()].map((path) => ({
      path,
      status: "added" as const,
      addedLines: [1, 2, 3, 4],
      changedRanges: [{ startLine: 1, endLine: 4 }],
    })),
  };
  expect((await adapter.detect(context.repositoryRoot, snapshot)).projectRoots).toEqual(["app"]);
  expect(await adapter.validate(context)).toEqual([]);
  expect(await adapter.supportFiles(context, diff)).toEqual(["app/support/fixture.py"]);
  expect(await adapter.discoverTests(context, diff)).toMatchObject([
    { id: "test_cart.py::TestCart::test_tax", line: 3 },
  ]);
  const setup = await adapter.setupPlan({
    ...context,
    worktreeRoot: context.repositoryRoot,
    role: "head",
  });
  expect(setup?.display).toContain(".[tests]");
});
