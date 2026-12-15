import { execFile } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, it } from "vitest";
import { inspectRun, loadConfig, prepareRun } from "../src/index.js";

const exec = promisify(execFile);

it("plans the requested commits even when the checkout and dirty files disagree", async () => {
  const root = await mkdtemp(join(tmpdir(), "patchproof-revisions-"));
  const git = async (...args: string[]) => (await exec("git", args, { cwd: root })).stdout.trim();
  const project = join(root, "app");
  const manifest = join(project, "package.json");
  const file = join(project, "cart.test.js");
  try {
    await git("init", "-b", "main");
    await git("config", "user.email", "fixture@example.com");
    await git("config", "user.name", "Fixture");
    await mkdir(project);
    await writeFile(manifest, JSON.stringify({ devDependencies: { jest: "30" } }));
    await git("add", ".");
    await git("commit", "-m", "base");
    await writeFile(manifest, JSON.stringify({ devDependencies: { vitest: "4" } }));
    await writeFile(join(project, "pnpm-lock.yaml"), "");
    await writeFile(join(project, "helper.js"), "// helper");
    await writeFile(file, "\n\ndescribe('cart', () => {\n test('tax', () => {})\n})\n");
    await git("add", ".");
    await git("commit", "-m", "head");
    const head = await git("rev-parse", "HEAD");
    await git("checkout", "--detach", "HEAD~1");
    await writeFile(file, "test('local', () => {})");
    await writeFile(manifest, "{}");
    const { config } = await loadConfig(root, undefined, { base: "HEAD", head });
    const options = {
      repositoryRoot: root,
      allowDirty: true,
      config: { ...config, tests: { ...config.tests, support: ["helper.js"] } },
    };
    const before = await git("worktree", "list");
    const result = await inspectRun(options);
    expect(result.repository).toMatchObject({
      projectRoot: "app",
      dirtyOverride: true,
      headSha: head,
    });
    expect(result.tests).toMatchObject([
      { id: "cart.test.js::cart > tax", line: 4, nameParts: ["cart", "tax"] },
    ]);
    expect(result.supportFiles).toEqual(["app/helper.js"]);
    expect(result.commands.base?.setup).toContain("npm ci");
    expect(result.commands.base?.suite).toContain("jest");
    expect(result.commands.setup).toContain("pnpm install");
    expect(result.commands.suite).toContain("vitest");
    const controller = new AbortController();
    const prepared = await prepareRun({
      ...options,
      consent: "interactive",
      signal: controller.signal,
    });
    expect(prepared.preview.commands.join("\n")).toContain("vitest");
    expect(prepared.preview.commands.join("\n")).toContain("jest");
    controller.abort();
    await expect(prepared.execute()).rejects.toMatchObject({ name: "AbortError" });
    expect(await git("worktree", "list")).toBe(before);
    expect(await readFile(file, "utf8")).toBe("test('local', () => {})");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 60000);
