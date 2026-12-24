import test from "node:test";
import assert from "node:assert/strict";
import { expand, cases } from "./community-cases.mjs";
const sample = {
  id: "case-1",
  repo: "owner/example",
  title: "Preserve empty items",
  base: "a".repeat(40),
  head: "b".repeat(40),
  adapter: "python",
};
test("community cases reject commands, ambiguous revisions and path escapes", () => {
  for (const patch of [
    { id: "../bad" },
    { repo: "owner/project/path" },
    { repo: "--upload-pack/x" },
    { head: "main" },
    { support: ["tests/../implementation.py"] },
    { support: ["tests/**"] },
    { pytest: "latest" },
    { python: "3.x" },
    { adapter: "javascript", python: "3.11" },
    { head: sample.base },
    { targetedTest: ["true"] },
    { dependencies: ["--index-url"] },
    { dependencies: ["pkg@https://example.com"] },
    { adapter: "javascript", dependencies: [] },
  ]) {
    assert.throws(() => expand({ ...sample, ...patch }));
  }
});
test("preserve native runner evidence and explicit requirements", () => {
  const item = expand({ ...sample, dependencies: ["httpx==0.28.1"] });
  assert.equal(item.repository, "https://github.com/owner/example.git");
  assert.equal(item.setup.at(-1), "httpx==0.28.1");
  assert.equal(item.targetedTest, undefined);
  assert.ok(expand({ ...sample, pytest: "9.1.1" }).setup.includes("pytest==9.1.1"));
  assert.equal(expand({ ...sample, adapter: "javascript" }).setup, undefined);
});
test("the catalog is unique across the original and community datasets", async () => {
  const all = await cases();
  for (const key of ["id", "head"]) assert.equal(new Set(all.map((c) => c[key])).size, all.length);
});
