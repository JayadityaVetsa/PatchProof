import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import {
  computeDiff,
  createWorktrees,
  mergeBaseForPair,
  snapshotAtRevision,
  resolveRevision,
  transplantFiles,
} from "../src/index.js";

const exec = promisify(execFile);
const repositories: string[] = [];
afterEach(async () => {
  for (const root of repositories.splice(0)) await rm(root, { recursive: true, force: true });
});

async function fixtureRepository(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "patchproof-git-"));
  repositories.push(root);
  await exec("git", ["init", "-b", "main"], { cwd: root });
  await exec("git", ["config", "user.email", "fixture@example.com"], { cwd: root });
  await exec("git", ["config", "user.name", "Fixture"], { cwd: root });
  await writeFile(join(root, "test_sample.py"), "def test_one():\n    assert True\n");
  await exec("git", ["add", "."], { cwd: root });
  await exec("git", ["commit", "-m", "base"], { cwd: root });
  return root;
}

describe("Git isolation", () => {
  it("preserves non-ASCII paths, ++ edits and immutable source spans", async () => {
    const root = await fixtureRepository();
    const git = async (...args: string[]) => exec("git", args, { cwd: root });
    const base = await resolveRevision(root, "HEAD");
    const name = "café value.test.ts";
    await writeFile(join(root, name), "\n++value;\n");
    await git("mv", "test_sample.py", "test_renamed.py");
    await git("add", ".");
    await git("commit", "-m", "feature");
    const head = await resolveRevision(root, "HEAD");
    await git("checkout", "--detach", base);
    await git("commit", "--allow-empty", "-m", "advance main");
    expect(await mergeBaseForPair(root, "HEAD", head)).toBe(base);
    await expect(mergeBaseForPair(root, "missing", head)).rejects.toThrow(/unavailable/);
    const diff = await computeDiff(root, base, head);
    expect(diff.entries).toMatchObject([
      { path: name, status: "added", addedLines: [1, 2] },
      { path: "test_renamed.py", oldPath: "test_sample.py", status: "renamed", addedLines: [] },
    ]);
    const snapshot = await snapshotAtRevision(root, head);
    expect(await snapshot.readFile(name)).toBe("\n++value;\n");
    await expect(snapshot.readFile("test_sample.py")).rejects.toThrow(/regular file/);
    await expect(
      transplantFiles(root, head, root, [name], ["*.test.ts"], snapshot),
    ).rejects.toThrow(/active checkout/);
  });

  it("computes changed lines and cleans worktrees", async () => {
    const root = await fixtureRepository();
    const base = await resolveRevision(root, "HEAD");
    await writeFile(
      join(root, "test_sample.py"),
      "def test_one():\n    assert True\n\ndef test_two():\n    assert False\n",
    );
    await exec("git", ["add", "."], { cwd: root });
    await exec("git", ["commit", "-m", "head"], { cwd: root });
    const head = await resolveRevision(root, "HEAD");
    const diff = await computeDiff(root, base, head);
    expect(diff.entries[0]?.addedLines.length).toBeGreaterThan(0);
    expect(diff.entries[0]?.changedRanges).toEqual([{ startLine: 3, endLine: 5 }]);
    const worktrees = await createWorktrees(root, base, head);
    expect(await worktrees.cleanup()).toEqual([]);
  });

  it("rejects traversal and production-file transplants", async () => {
    const root = await fixtureRepository();
    const head = await resolveRevision(root, "HEAD");
    await expect(transplantFiles(root, head, root, ["../outside"], ["tests/**"])).rejects.toThrow(
      /Unsafe repository path/,
    );
    await expect(
      transplantFiles(root, head, root, ["test_sample.py"], ["tests/**"]),
    ).rejects.toThrow(/non-test path/);
  });
});
