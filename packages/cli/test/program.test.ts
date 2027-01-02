import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inspectRun, prepareRun } from "@patchproof/core";
import type * as ProofCore from "@patchproof/core";
import { findRepositoryRoot } from "@patchproof/git";
import { runCli } from "../src/program.js";

vi.mock("@patchproof/git", () => ({ findRepositoryRoot: vi.fn() }));
vi.mock("@patchproof/core", async (importOriginal) => ({
  ...(await importOriginal<typeof ProofCore>()),
  inspectRun: vi.fn(),
  prepareRun: vi.fn(),
}));

describe("CLI contract", () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "patchproof-cli-"));
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    vi.mocked(findRepositoryRoot).mockResolvedValue(root);
    vi.stubEnv("PATCHPROOF_TIMEOUT", undefined);
    vi.stubEnv("PATCHPROOF_APPROVED", undefined);
    vi.stubEnv("CI", "false");
    vi.stubEnv("GITHUB_ACTIONS", "false");
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  });

  it.each([
    ["check", "--bad"],
    ["check", "--timeout", "0"],
    ["check", "--timeout", "25h"],
    ["check", "--timeout", "later"],
    ["inspect", "--adapter", "unsupported"],
    ["demo"],
    ["report", "--output", "-"],
  ])("returns usage exit 2 before invoking Git for %s %s %s", async (...args) => {
    expect(await runCli(args)).toBe(2);
    expect(findRepositoryRoot).not.toHaveBeenCalled();
  });
  it("writes help and version without a repository", async () => {
    expect(await runCli([])).toBe(0);
    expect(await runCli(["--version"])).toBe(0);
    expect(process.stdout.write).toHaveBeenCalledWith(expect.stringContaining("demo"));
    expect(findRepositoryRoot).not.toHaveBeenCalled();
  });
  it("renders a demo without Git and refuses to clobber an existing file", async () => {
    const path = join(root, "try me.html");
    expect(await runCli(["demo", "--output", path])).toBe(0);
    expect(await readFile(path, "utf8")).toMatch(/<html/i);
    await writeFile(path, "keep me");
    expect(await runCli(["demo", "--output", path])).toBe(2);
    expect(await readFile(path, "utf8")).toBe("keep me");
    expect(findRepositoryRoot).not.toHaveBeenCalled();
  });
  it("rejects malformed reports before creating output", async () => {
    const input = join(root, "input.json");
    const output = join(root, "output.html");
    await writeFile(input, "{}");
    expect(await runCli(["report", input, "--output", output])).toBe(2);
    await expect(readFile(output)).rejects.toMatchObject({ code: "ENOENT" });
  });
  it("inspects committed revisions without preparing a proof", async () => {
    vi.mocked(inspectRun).mockResolvedValueOnce({ schemaVersion: 1 } as Awaited<
      ReturnType<typeof inspectRun>
    >);
    const path = join(root, "inspection.json");
    expect(
      await runCli([
        "inspect",
        "--test",
        "tests/a.test.js",
        "--test",
        "tests/b.test.js::tax",
        "--base",
        "main",
        "--head",
        "feature",
        "--format",
        "json",
        "--output",
        path,
        "--allow-dirty",
      ]),
    ).toBe(0);
    expect(inspectRun).toHaveBeenCalledWith(
      expect.objectContaining({
        allowDirty: true,
        selectors: ["tests/a.test.js", "tests/b.test.js::tax"],
        config: expect.objectContaining({ base: "main", head: "feature" }),
      }),
    );
    expect(JSON.parse(await readFile(path, "utf8"))).toEqual({ schemaVersion: 1 });
    expect(prepareRun).not.toHaveBeenCalled();
  });
  it.each([
    ["proven", 0],
    ["not_proven", 1],
    ["regression", 1],
    ["inconclusive", 3],
  ] as const)("propagates %s as exit %i", async (aggregate, expected) => {
    const before = ["SIGINT", "SIGTERM"].map((s) => process.listenerCount(s));
    vi.mocked(prepareRun).mockResolvedValueOnce({
      preview: {} as never,
      execute: vi.fn().mockResolvedValue({ aggregate }),
    });
    expect(
      await runCli([
        "check",
        "--test",
        "a.test.ts",
        "--yes",
        "--timeout",
        "1200ms",
        "--format",
        "json",
      ]),
    ).toBe(expected);
    expect(prepareRun).toHaveBeenCalledWith(
      expect.objectContaining({
        consent: "flag",
        selectors: ["a.test.ts"],
        config: expect.objectContaining({
          execution: expect.objectContaining({ timeoutSeconds: 2 }),
        }),
      }),
    );
    expect(["SIGINT", "SIGTERM"].map((s) => process.listenerCount(s))).toEqual(before);
  });
  it("reports interrupted execution without printing partial JSON", async () => {
    vi.mocked(prepareRun).mockImplementationOnce(async () => {
      const handler = process.listeners("SIGINT").at(-1)!;
      handler("SIGINT");
      throw new Error("aborted");
    });
    expect(await runCli(["check", "--yes"])).toBe(4);
    expect(process.stdout.write).not.toHaveBeenCalled();
  });
  it("separates invalid configuration from failed setup and redacts details", async () => {
    vi.mocked(prepareRun).mockRejectedValueOnce(new Error("invalid base"));
    expect(await runCli(["check", "--yes"])).toBe(2);
    vi.mocked(prepareRun).mockResolvedValueOnce({
      preview: {} as never,
      execute: vi.fn().mockRejectedValue(new Error("token=private123")),
    });
    expect(await runCli(["check", "--yes"])).toBe(3);
    expect(process.stderr.write).toHaveBeenCalledWith(expect.stringContaining("[REDACTED]"));
    expect(process.stderr.write).not.toHaveBeenCalledWith(expect.stringContaining("private123"));
  });
  it("previews init YAML without creating directories and preserves overwrite refusal", async () => {
    expect(await runCli(["init", "--dry-run"])).toBe(0);
    expect(process.stderr.write).not.toHaveBeenCalled();
    expect(process.stdout.write).toHaveBeenCalledTimes(1);
    const previewed = vi.mocked(process.stdout.write).mock.calls[0]?.[0];
    expect(typeof previewed).toBe("string");
    await expect(readFile(join(root, ".github"))).rejects.toMatchObject({ code: "ENOENT" });

    vi.mocked(process.stdout.write).mockClear();
    expect(await runCli(["init"])).toBe(0);
    const workflowPath = join(root, ".github", "workflows", "patchproof.yml");
    const created = await readFile(workflowPath, "utf8");
    expect(previewed).toBe(created);

    await writeFile(workflowPath, "custom: true\n");
    expect(await runCli(["init"])).toBe(2);
    expect(process.stderr.write).toHaveBeenCalledWith(
      expect.stringContaining(".github/workflows/patchproof.yml already exists. No changes made."),
    );
    expect(await readFile(workflowPath, "utf8")).toBe("custom: true\n");

    vi.mocked(process.stdout.write).mockClear();
    expect(await runCli(["init", "--dry-run"])).toBe(0);
    expect(vi.mocked(process.stdout.write).mock.calls[0]?.[0]).toBe(created);
    expect(await readFile(workflowPath, "utf8")).toBe("custom: true\n");
  });
});
