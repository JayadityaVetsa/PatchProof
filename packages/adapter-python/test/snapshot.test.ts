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

it.each([
  ["Python AST parser", new PythonAdapter()],
  [
    "fallback parser",
    new PythonAdapter({ executable: process.execPath, argsPrefix: [], display: "bootstrap" }),
  ],
])("selects only the changed pytest method with the %s", async (_, adapter) => {
  const path = "app/test_cart.py";
  const base = [
    "class TestCart:",
    "    def test_total(self):",
    "        assert 1 == 1",
    "",
    "class TestRefund:",
    "    def test_total(self):",
    "        assert 2 == 2",
  ];
  const head = [...base];
  head[6] = "        assert 2 == 3";
  const changedLines = head.flatMap((line, index) => (line === base[index] ? [] : [index + 1]));
  const snapshot = (source: string[]) => ({
    files: new Set([path]),
    readFile: async () => source.join("\n") + "\n",
  });
  const context = {
    repositoryRoot: process.cwd(),
    projectRoot: "app",
    configuration: { include: [], exclude: [], support: [] },
  };
  const all = await adapter.discoverTests(
    { ...context, snapshot: snapshot(base) },
    {
      baseSha: "empty",
      headSha: "base",
      entries: [
        {
          path,
          status: "added",
          addedLines: base.map((_, index) => index + 1),
          changedRanges: [{ startLine: 1, endLine: base.length }],
        },
      ],
    },
  );
  expect(all.map((test) => test.id)).toEqual([
    "test_cart.py::TestCart::test_total",
    "test_cart.py::TestRefund::test_total",
  ]);

  const selected = await adapter.discoverTests(
    { ...context, snapshot: snapshot(head) },
    {
      baseSha: "base",
      headSha: "head",
      entries: [
        {
          path,
          status: "modified",
          addedLines: changedLines,
          changedRanges: [{ startLine: 7, endLine: 7 }],
        },
      ],
    },
  );
  expect(changedLines).toEqual([7]);
  expect(selected).toMatchObject([
    {
      id: "test_cart.py::TestRefund::test_total",
      displayName: "TestRefund::test_total",
      granularity: "case",
      sourceRange: { startLine: 6, endLine: 7 },
    },
  ]);
  const plan = await adapter.targetedTestPlan(selected[0]!, {
    ...context,
    worktreeRoot: context.repositoryRoot,
    role: "head",
  });
  expect(plan.args?.slice(-1)).toEqual(["test_cart.py::TestRefund::test_total"]);
});
