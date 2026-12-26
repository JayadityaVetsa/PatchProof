import { expect, it } from "vitest";
import { JavaScriptAdapter } from "@patchproof/adapter-javascript";
import { PythonAdapter } from "@patchproof/adapter-python";
import { selectTests } from "../src/selection.js";

const source = new Map([
  ["app/tests/cart.test.js", "test('tax',()=>{}); test('shipping',()=>{});"],
  ["app/tests/dup.test.js", "test('x',()=>{}); test('x',()=>{});"],
  ["app/tests/test_tax.py", "def test_tax(): pass\ndef test_fee(): pass\n"],
  ["app/tests/skip.test.js", "test('skip',()=>{});"],
  ["app/helpers.js", "export const tax=0;"],
  ["elsewhere.test.js", "test('outside',()=>{});"],
]);
const context = {
  repositoryRoot: ".",
  projectRoot: "app",
  snapshot: {
    files: new Set(source.keys()),
    async readFile(path: string) {
      return source.get(path)!;
    },
  },
  configuration: { include: [], exclude: ["**/skip.test.js"], support: ["helpers.js"] },
};
const diff = {
  baseSha: "a",
  headSha: "b",
  entries: [{ path: "app/helpers.js", status: "modified", addedLines: [1], changedRanges: [] }],
} as const;
const js = new JavaScriptAdapter();
const file = "tests/cart.test.js";
const id = file + "::tax";
it("keeps helper-only selection opt-in and deduplicates overlapping file, glob and case selectors", async () => {
  expect(await selectTests(js, context, diff)).toEqual([]);
  const tests = await selectTests(js, context, diff, ["**/cart*.js", file, id, id]);
  expect(tests.map((t) => t.id)).toEqual([id, file + "::shipping"]);
  expect(tests[0]).toMatchObject({
    changeKind: "unchanged",
    changedRanges: [],
    file: "app/" + file,
  });
  expect(await js.supportFiles(context, diff)).toEqual(["app/helpers.js"]);
  expect(await selectTests(js, context, diff, [id])).toHaveLength(1);
});
it("selects one unchanged pytest case using the project-relative ID", async () => {
  const requested = "tests/test_tax.py::test_fee";
  expect(await selectTests(new PythonAdapter(), context, diff, [requested])).toMatchObject([
    { id: requested, changeKind: "unchanged" },
  ]);
});
it.each([
  "",
  "../x",
  "/tmp/test.js",
  "C:/test.js",
  "tests/skip.test.js",
  "helpers.js",
  "elsewhere.test.js",
  file + "::typo",
  "tests/dup.test.js::x",
])("rejects invalid or ambiguous selector %s even with a valid sibling", async (selector) => {
  await expect(selectTests(js, context, diff, [id, selector])).rejects.toThrow(
    /unsafe|eligible|unambiguously/i,
  );
});
it("never widens an exact case into a custom file-only runner", async () => {
  await expect(
    selectTests(
      js,
      {
        ...context,
        configuration: { ...context.configuration, targetedTest: ["runner", "{test_file}"] },
      },
      diff,
      [id],
    ),
  ).rejects.toThrow(/whole test file/);
});
