import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runAction } from "../src/action.js";
import type * as ProofCore from "@patchproof/core";

const fixture = vi.hoisted(() => ({
  event: {
    eventName: "pull_request",
    sha: "merge",
    payload: { pull_request: { base: { sha: "base" }, head: { sha: "feature" } } },
  },
  inputs: {} as Record<string, string>,
  output: vi.fn(),
  failed: vi.fn(),
  info: vi.fn(),
  write: vi.fn(),
  upload: vi.fn(),
  loadConfig: vi.fn(),
  prepare: vi.fn(),
  resolveBase: vi.fn(),
  execute: vi.fn(),
}));
vi.mock("@actions/artifact", () => ({
  DefaultArtifactClient: class {
    uploadArtifact = fixture.upload;
  },
}));
vi.mock("@actions/core", () => ({
  getInput: (name: string) => fixture.inputs[name] ?? "",
  getBooleanInput: (name: string) => fixture.inputs[name] === "true",
  setFailed: fixture.failed,
  setOutput: fixture.output,
  info: fixture.info,
  summary: { addRaw: () => ({ write: fixture.write }) },
}));
vi.mock("@actions/github", () => ({ context: fixture.event }));
vi.mock("@patchproof/git", () => ({
  findRepositoryRoot: async () => "/repo",
  mergeBaseForPair: fixture.resolveBase,
}));
vi.mock("@patchproof/core", async (importOriginal) => ({
  ...(await importOriginal<typeof ProofCore>()),
  loadConfig: fixture.loadConfig,
  prepareRun: fixture.prepare,
}));

describe("GitHub Action", () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "patchproof-action-"));
    vi.stubEnv("RUNNER_TEMP", root);
    fixture.inputs = {};
    fixture.event.eventName = "pull_request";
    fixture.event.payload.pull_request.head.sha = "feature";
    fixture.resolveBase.mockResolvedValue("common");
    fixture.loadConfig.mockResolvedValue({ config: {} });
    fixture.prepare.mockResolvedValue({ execute: fixture.execute });
    fixture.execute.mockResolvedValue({
      repository: { baseSha: "common", headSha: "feature", projectRoot: "." },
      execution: { adapter: "javascript" },
      tests: [
        {
          id: "example",
          status: "not_proven",
          granularity: "case",
          selection: { reason: "added", changedRanges: [] },
          diagnostics: [],
        },
      ],
      aggregate: "not_proven",
      suite: { status: "healthy", diagnostics: [] },
      diagnostics: [],
      limitations: [],
    });
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
    await rm(root, { recursive: true, force: true });
  });

  it("uses the common ancestor with the PR head and writes counts and an isolated report", async () => {
    fixture.inputs.tests = "tests/test_a.py\r\n tests/test_b.py::test_fee \n";
    await runAction();
    expect(fixture.prepare).toHaveBeenCalledWith(
      expect.objectContaining({ selectors: ["tests/test_a.py", "tests/test_b.py::test_fee"] }),
    );
    expect(fixture.resolveBase).toHaveBeenCalledWith("/repo", "base", "feature");
    expect(fixture.loadConfig).toHaveBeenCalledWith(
      "/repo",
      undefined,
      expect.objectContaining({ base: "common", head: "feature" }),
    );
    expect(fixture.output).toHaveBeenCalledWith("status", "not_proven");
    expect(fixture.output).toHaveBeenCalledWith("selected-count", 1);
    expect(fixture.output).toHaveBeenCalledWith("not-proven-count", 1);
    expect(fixture.output).toHaveBeenCalledWith("still-failing-count", 0);
    const path = fixture.output.mock.calls.find(([key]) => key === "report-path")?.[1];
    expect(path.startsWith(root)).toBe(true);
    expect(JSON.parse(await readFile(path, "utf8")).aggregate).toBe("not_proven");
    expect(fixture.write).toHaveBeenCalledOnce();
    expect(fixture.upload).not.toHaveBeenCalled();
    expect(fixture.failed).toHaveBeenCalledWith("PatchProof aggregate: not_proven");
  });

  it("respects explicit base, head, status policy and upload choice", async () => {
    fixture.inputs = {
      base: "override",
      head: "candidate",
      "fail-on": "regression, inconclusive",
      "upload-report": "true",
    };
    await runAction();
    expect(fixture.resolveBase).not.toHaveBeenCalled();
    expect(fixture.loadConfig).toHaveBeenCalledWith(
      "/repo",
      undefined,
      expect.objectContaining({ base: "override", head: "candidate" }),
    );
    expect(fixture.upload).toHaveBeenCalledOnce();
    expect(fixture.failed).not.toHaveBeenCalled();
  });

  it.each([
    ["adapter", "rust"],
    ["fail-on", "never"],
    ["fail-on", "regression,"],
  ])("refuses invalid %s before execution", async (name, value) => {
    fixture.inputs[name] = value;
    await runAction();
    expect(fixture.output).toHaveBeenCalledWith("status", "error");
    expect(fixture.output).not.toHaveBeenCalledWith("selected-count", expect.anything());
    expect(fixture.failed).toHaveBeenCalledOnce();
    expect(fixture.prepare).not.toHaveBeenCalled();
  });

  it("emits selected-count 0 when no tests are selected", async () => {
    fixture.execute.mockResolvedValueOnce({
      repository: { baseSha: "common", headSha: "feature", projectRoot: "." },
      execution: { adapter: "javascript" },
      tests: [],
      aggregate: "no_tests",
      suite: { status: "healthy", diagnostics: [] },
      diagnostics: [],
      limitations: [],
    });
    await runAction();
    expect(fixture.output).toHaveBeenCalledWith("status", "no_tests");
    expect(fixture.output).toHaveBeenCalledWith("selected-count", 0);
    expect(fixture.output).toHaveBeenCalledWith("proven-count", 0);
  });

  it("emits selected-count for multiple selected tests", async () => {
    fixture.execute.mockResolvedValueOnce({
      repository: { baseSha: "common", headSha: "feature", projectRoot: "." },
      execution: { adapter: "javascript" },
      tests: [
        {
          id: "a",
          status: "proven",
          granularity: "case",
          selection: { reason: "added", changedRanges: [] },
          diagnostics: [],
        },
        {
          id: "b",
          status: "not_proven",
          granularity: "case",
          selection: { reason: "added", changedRanges: [] },
          diagnostics: [],
        },
        {
          id: "c",
          status: "inconclusive",
          granularity: "case",
          selection: { reason: "added", changedRanges: [] },
          diagnostics: [],
        },
      ],
      aggregate: "inconclusive",
      suite: { status: "healthy", diagnostics: [] },
      diagnostics: [],
      limitations: [],
    });
    await runAction();
    expect(fixture.output).toHaveBeenCalledWith("selected-count", 3);
    expect(fixture.output).toHaveBeenCalledWith("proven-count", 1);
    expect(fixture.output).toHaveBeenCalledWith("not-proven-count", 1);
    expect(fixture.output).toHaveBeenCalledWith("inconclusive-count", 1);
  });

  it("does not emit selected-count when execution fails before a report exists", async () => {
    fixture.prepare.mockRejectedValueOnce(new Error("setup failed"));
    await runAction();
    expect(fixture.output).toHaveBeenCalledWith("status", "error");
    expect(fixture.output).not.toHaveBeenCalledWith("selected-count", expect.anything());
    expect(fixture.failed).toHaveBeenCalledWith("setup failed");
  });

  it("does not substitute the synthetic merge commit for a missing PR head", async () => {
    fixture.event.payload.pull_request.head.sha = "";
    await runAction();
    expect(fixture.prepare).not.toHaveBeenCalled();
    expect(fixture.failed).toHaveBeenCalledWith(expect.stringContaining("SHAs"));
  });
  it("refuses pull_request_target", async () => {
    fixture.event.eventName = "pull_request_target";
    await runAction();
    expect(fixture.failed).toHaveBeenCalledWith(expect.stringContaining("pull_request_target"));
    expect(fixture.prepare).not.toHaveBeenCalled();
  });
  it("preserves the completed verdict if upload fails", async () => {
    fixture.inputs = { "upload-report": "true" };
    fixture.upload.mockRejectedValueOnce(new Error("artifact unavailable"));
    await runAction();
    expect(fixture.output).toHaveBeenCalledWith("status", "not_proven");
    expect(fixture.output).not.toHaveBeenCalledWith("status", "error");
    expect(fixture.failed).toHaveBeenCalledWith("artifact unavailable");
  });
});
