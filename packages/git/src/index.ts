import { execFile } from "node:child_process";
import { lstat, mkdtemp, mkdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { promisify } from "node:util";
import type {
  RepositoryDiff,
  RepositoryDiffEntry,
  RepositorySnapshot,
  SourceRange,
} from "@patchproof/adapter-api";
import { minimatch } from "minimatch";

const execFileAsync = promisify(execFile);

async function git(root: string, args: readonly string[], raw = false): Promise<string> {
  const { stdout } = await execFileAsync("git", ["--no-optional-locks", "-C", root, ...args], {
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
  return raw ? stdout : stdout.replace(/\r?\n$/, "");
}

export async function findRepositoryRoot(cwd: string): Promise<string> {
  return resolve(await git(cwd, ["rev-parse", "--show-toplevel"]));
}

export async function resolveRevision(root: string, ref: string): Promise<string> {
  try {
    return await git(root, ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`]);
  } catch {
    throw new Error(`Git revision '${ref}' is unavailable. Fetch full history and retry.`);
  }
}

export async function mergeBaseForPair(root: string, base: string, head: string): Promise<string> {
  const [baseSha, headSha] = await Promise.all([
    resolveRevision(root, base),
    resolveRevision(root, head),
  ]);
  let common: string;
  try {
    common = await git(root, ["merge-base", "--all", baseSha, headSha]);
  } catch {
    throw new Error("No common ancestor found for base and head. Fetch full history and retry.");
  }
  if (!common || common.includes("\n")) {
    throw new Error(
      "Base and head have no unique merge base. Fetch full history or pass an explicit ancestor commit.",
    );
  }
  return common;
}

export async function mergeBase(root: string, head = "HEAD"): Promise<string> {
  const candidates = ["origin/main", "main", "origin/master", "master"];
  for (const candidate of candidates) {
    try {
      return await mergeBaseForPair(root, candidate, head);
    } catch {
      // Try the next conventional default branch.
    }
  }
  throw new Error("Unable to infer a base revision. Pass --base explicitly.");
}

export async function isAncestor(root: string, base: string, head: string): Promise<boolean> {
  try {
    await git(root, ["merge-base", "--is-ancestor", base, head]);
    return true;
  } catch {
    return false;
  }
}

export async function isDirty(root: string): Promise<boolean> {
  return (
    (await git(root, [
      "-c",
      "core.fsmonitor=false",
      "status",
      "--porcelain=v1",
      "--untracked-files=normal",
    ])) !== ""
  );
}

export async function computeDiff(
  root: string,
  baseSha: string,
  headSha: string,
): Promise<RepositoryDiff> {
  // The raw NUL-delimited records preserve filenames verbatim. Pair them with Git's
  // ordered patch sections, whose zero-context hunk headers give exact head ranges.
  const output = await git(root, [
    "diff",
    "--find-renames",
    "--raw",
    "-z",
    "--unified=0",
    "--inter-hunk-context=0",
    "--no-color",
    "--no-ext-diff",
    "--no-textconv",
    "--submodule=short",
    baseSha,
    headSha,
    "--",
  ]);
  const entries: RepositoryDiffEntry[] = [];
  if (!output) return { baseSha, headSha, entries };
  const delimiter = output.indexOf("\0\0");
  if (delimiter < 0) throw new Error("Git did not return a complete diff.");
  const records = output.slice(0, delimiter).split("\0");
  const patches = output.slice(delimiter + 2).split(/^diff --git /m);
  let patchIndex = 1;
  for (let index = 0; index < records.length;) {
    const kind = records[index++]?.split(" ").at(-1)?.[0];
    const oldPath = kind === "R" ? records[index++] : undefined;
    const path = records[index++];
    // Git renders a file-type change as a deletion followed by an addition.
    if (kind === "T") patchIndex++;
    const patch = patches[patchIndex++];
    if (!kind || !path || patch === undefined) {
      throw new Error("Git diff entries and patches do not correspond.");
    }
    const addedLines: number[] = [];
    const changedRanges: SourceRange[] = [];
    for (const hunk of patch.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
      const startLine = Number(hunk[1]);
      const count = Number(hunk[2] ?? 1);
      if (!count) continue;
      changedRanges.push({ startLine, endLine: startLine + count - 1 });
      for (let i = 0; i < count; i++) addedLines.push(startLine + i);
    }
    entries.push({
      status:
        kind === "R" ? "renamed" : kind === "A" ? "added" : kind === "D" ? "deleted" : "modified",
      ...(oldPath ? { oldPath } : {}),
      path,
      addedLines,
      changedRanges,
    });
  }
  if (patchIndex !== patches.length) throw new Error("Unexpected extra Git patch sections.");
  return { baseSha, headSha, entries };
}

function safeRepositoryPath(path: string): string {
  if (
    isAbsolute(path) ||
    path.includes("\\") ||
    path.includes("\0") ||
    path
      .split("/")
      .some(
        (part) =>
          !part ||
          part === "." ||
          part === ".." ||
          part.toLowerCase() === ".git" ||
          /^[a-z]:/i.test(part),
      )
  ) {
    throw new Error(`Unsafe repository path: ${path}`);
  }
  return path;
}

export interface ManagedWorktrees {
  readonly root: string;
  readonly base: string;
  readonly head: string;
  cleanup(): Promise<readonly string[]>;
}

export async function createWorktrees(
  repositoryRoot: string,
  baseSha: string,
  headSha: string,
): Promise<ManagedWorktrees> {
  const root = await mkdtemp(join(tmpdir(), "patchproof-"));
  const base = join(root, "base");
  const head = join(root, "head");
  const journal = join(root, "cleanup.json");
  await writeFile(journal, JSON.stringify({ repositoryRoot, paths: [base, head] }), "utf8");
  const created: string[] = [];
  try {
    await git(repositoryRoot, ["worktree", "add", "--detach", base, baseSha]);
    created.push(base);
    await git(repositoryRoot, ["worktree", "add", "--detach", head, headSha]);
    created.push(head);
  } catch (error) {
    for (const path of created.reverse()) {
      try {
        await git(repositoryRoot, ["worktree", "remove", "--force", path]);
      } catch {
        // Cleanup continues below.
      }
    }
    await rm(root, { recursive: true, force: true });
    throw error;
  }
  return {
    root,
    base,
    head,
    async cleanup() {
      const failures: string[] = [];
      for (const path of [base, head]) {
        try {
          await git(repositoryRoot, ["worktree", "remove", "--force", path]);
        } catch (error) {
          failures.push(`${path}: ${String(error)}`);
        }
      }
      if (!failures.length) await rm(root, { recursive: true, force: true });
      return failures;
    },
  };
}

export async function transplantFiles(
  repositoryRoot: string,
  headSha: string,
  baseWorktree: string,
  paths: readonly string[],
  allowedPatterns: readonly string[],
  snapshot?: RepositorySnapshot,
): Promise<void> {
  const source = snapshot ?? (await snapshotAtRevision(repositoryRoot, headSha));
  for (const input of paths) {
    const path = safeRepositoryPath(input);
    if (
      !allowedPatterns.some((pattern) => minimatch(path, pattern, { dot: true, nonegate: true }))
    ) {
      throw new Error(`Refusing to transplant non-test path '${path}'.`);
    }
    if (!source.files.has(path)) throw new Error(`Expected a regular file at '${path}' on head.`);
  }
  if ((await realpath(baseWorktree)) === (await realpath(repositoryRoot))) {
    throw new Error("Refusing to transplant into the active checkout.");
  }
  for (const path of paths) {
    let content: Buffer;
    try {
      const { stdout } = await execFileAsync(
        "git",
        ["-C", repositoryRoot, "cat-file", "blob", `${headSha}:${path}`],
        {
          encoding: "buffer",
          windowsHide: true,
          maxBuffer: 20 * 1024 * 1024,
        },
      );
      content = stdout;
    } catch {
      throw new Error(`Unable to read '${path}' from head revision.`);
    }
    // Check each component before descending. A lexical prefix check alone cannot
    // prevent a path in the base revision from following a link outside its tree.
    const parts = path.split("/");
    const filename = parts.pop()!;
    let directory = baseWorktree;
    for (const part of parts) {
      directory = join(directory, part);
      try {
        await mkdir(directory);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        if (!(await lstat(directory)).isDirectory()) {
          throw new Error(`Unsafe transplant directory for '${path}'.`);
        }
      }
    }
    const target = join(directory, filename);
    try {
      const existing = await lstat(target);
      if (!existing.isFile() || existing.nlink !== 1) {
        throw new Error(`Unsafe transplant target '${path}'.`);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    await writeFile(target, content);
  }
}

export async function readAtRevision(
  root: string,
  revision: string,
  path: string,
): Promise<string> {
  // Leading whitespace and blank lines are significant for source spans, especially in Python.
  return await git(root, ["cat-file", "blob", `${revision}:${safeRepositoryPath(path)}`], true);
}

export async function snapshotAtRevision(root: string, sha: string): Promise<RepositorySnapshot> {
  const listing = await git(root, ["ls-tree", "-r", "-z", "--full-tree", sha], true);
  const files = new Set<string>();
  for (const record of listing.split("\0")) {
    // Exclude symlinks and submodules, which Git also represents as tree entries.
    if (record.startsWith("100")) files.add(record.slice(record.indexOf("\t") + 1));
  }
  const contents = new Map<string, Promise<string>>();
  return {
    files,
    async readFile(path: string) {
      if (!files.has(path)) throw new Error(`No regular file '${path}' at ${sha}.`);
      let value = contents.get(path);
      if (!value) {
        value = readAtRevision(root, sha, path);
        contents.set(path, value);
      }
      return await value;
    },
  };
}

/** Match only regular, tracked files under the selected project on head. */
export function matchSnapshotFiles(
  snapshot: RepositorySnapshot,
  projectRoot: string,
  pattern: string,
  exact: boolean,
): Set<string> {
  safeRepositoryPath(pattern);
  const prefix = projectRoot === "." ? "" : projectRoot + "/";
  const literal = prefix + pattern;
  if (snapshot.files.has(literal)) return new Set([literal]);
  if (exact) return new Set();
  const matches = new Set<string>();
  for (const file of snapshot.files) {
    if (
      file.startsWith(prefix) &&
      minimatch(file.slice(prefix.length), pattern, {
        dot: true,
        nonegate: true,
        nocomment: true,
        nobrace: true,
        noext: true,
      })
    ) {
      matches.add(file);
    }
  }
  return matches;
}
