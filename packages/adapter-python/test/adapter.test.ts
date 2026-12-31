import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PythonAdapter, pytestCaseSummary } from "../src/index.js";

describe("Python adapter", () => {
  it("detects pytest projects and discovers a changed test function", async () => {
    const root = await mkdtemp(join(tmpdir(), "patchproof-python-"));
    await mkdir(join(root, "tests"));
    await writeFile(
      join(root, "pyproject.toml"),
      "[project]\nname='fixture'\nversion='0.0.0'\n[tool.pytest.ini_options]\ntestpaths=['tests']\n",
    );
    await writeFile(
      join(root, "tests", "test_value.py"),
      "def test_boundary():\n    assert 1 == 2\n",
    );
    const adapter = new PythonAdapter({
      executable: process.execPath,
      argsPrefix: [],
      display: process.execPath,
    });
    expect((await adapter.detect(root)).confidence).toBe("high");
    const tests = await adapter.discoverTests(
      {
        repositoryRoot: root,
        projectRoot: ".",
        configuration: { include: [], exclude: [], support: [] },
      },
      {
        baseSha: "base",
        headSha: "head",
        entries: [
          {
            status: "added",
            path: "tests/test_value.py",
            addedLines: [1, 2],
            changedRanges: [{ startLine: 1, endLine: 2 }],
          },
        ],
      },
    );
    expect(tests[0]).toMatchObject({
      displayName: "test_boundary",
      granularity: "case",
      sourceRange: { startLine: 1, endLine: 2 },
    });
  });

  it("selects parametrized tests when a changed line is inside the body", async () => {
    const root = await mkdtemp(join(tmpdir(), "patchproof-python-spans-"));
    await mkdir(join(root, "tests"));
    await writeFile(
      join(root, "pyproject.toml"),
      "[tool.pytest.ini_options]\ntestpaths=['tests']\n",
    );
    await writeFile(
      join(root, "tests", "test_value.py"),
      [
        "import pytest",
        "",
        "@pytest.mark.parametrize('value', [1, 2])",
        "def test_boundary(value):",
        "    observed = value + 1",
        "    assert observed > value",
      ].join("\n"),
    );
    const tests = await new PythonAdapter().discoverTests(
      {
        repositoryRoot: root,
        projectRoot: ".",
        configuration: { include: [], exclude: [], support: [] },
      },
      {
        baseSha: "base",
        headSha: "head",
        entries: [
          {
            status: "modified",
            path: "tests/test_value.py",
            addedLines: [5],
            changedRanges: [{ startLine: 5, endLine: 5 }],
          },
        ],
      },
    );
    expect(tests[0]).toMatchObject({
      displayName: "test_boundary",
      granularity: "case",
      sourceRange: { startLine: 3, endLine: 6 },
    });
  });

  it("only accepts pytest assertion exits as assertion failure", () => {
    const adapter = new PythonAdapter({
      executable: process.execPath,
      argsPrefix: [],
      display: process.execPath,
    });
    expect(
      adapter.normalize(
        {
          exitCode: 1,
          signal: null,
          stdout: "===== FAILURES =====\nAssertionError",
          stderr: "",
          timedOut: false,
          interrupted: false,
        },
        "test",
      ),
    ).toBe("assertion_failure");
    expect(
      adapter.normalize(
        {
          exitCode: 2,
          signal: null,
          stdout: "",
          stderr: "ImportError",
          timedOut: false,
          interrupted: false,
        },
        "test",
      ),
    ).toBe("infrastructure_failure");
  });

  it("requires assertion evidence beyond a pytest failure banner", () => {
    const adapter = new PythonAdapter({
      executable: process.execPath,
      argsPrefix: [],
      display: process.execPath,
    });
    const result = (stdout: string) =>
      adapter.normalize(
        {
          exitCode: 1,
          signal: null,
          stdout,
          stderr: "",
          timedOut: false,
          interrupted: false,
        },
        "test",
      );

    expect(result("===== FAILURES =====")).toBe("infrastructure_failure");
    expect(result(`${"=".repeat(200_000)} not a pytest failure banner`)).toBe(
      "infrastructure_failure",
    );
  });

  it("extracts a single pytest assertion reason and rejects ambiguity", () => {
    const adapter = new PythonAdapter();
    const evidence = (stdout: string) => ({
      command: { executable: "pytest", display: "pytest" },
      cwdRole: "base" as const,
      startedAt: "2026-01-01T00:00:00.000Z",
      durationMs: 1,
      exitCode: 1,
      signal: null,
      outcome: "assertion_failure" as const,
      stdout,
      stderr: "",
      truncated: false,
    });
    const test = {
      id: "tests/test_value.py::test_value",
      file: "tests/test_value.py",
      displayName: "test_value",
      changeKind: "added" as const,
      granularity: "case" as const,
      changedRanges: [{ startLine: 1, endLine: 2 }],
      selectionReason: "added",
      diagnostics: [],
    };
    expect(
      adapter.extractFailureReason?.(evidence("E AssertionError: expected fixed"), test),
    ).toEqual({ status: "available", type: "AssertionError", message: "expected fixed" });
    expect(
      adapter.extractFailureReason?.(
        evidence("E AssertionError: first\nE AssertionError: second"),
        test,
      ),
    ).toEqual({ status: "ambiguous" });
  });

  it("runs explicit Python commands inside an isolated worktree environment", async () => {
    const root = await mkdtemp(join(tmpdir(), "patchproof-python environment with spaces-"));
    await writeFile(join(root, "pyproject.toml"), "[project]\nname='fixture'\nversion='0.0.0'\n");
    const adapter = new PythonAdapter({
      executable: process.execPath,
      argsPrefix: [],
      display: process.execPath,
    });
    const context = {
      repositoryRoot: root,
      worktreeRoot: root,
      projectRoot: ".",
      role: "head" as const,
      configuration: {
        setup: ["python", "-m", "pip", "install", "-e", ".[dev]"],
        targetedTest: ["python", "-m", "pytest", "-q", "{test_id}"],
        suite: ["python", "-m", "pytest", "-q"],
        include: [],
        exclude: [],
        support: [],
      },
    };

    const setup = await adapter.setupPlan(context);
    expect(setup?.display).toContain("create isolated Python environment");
    expect(setup?.display).toContain("python -m pip install -e .[dev]");
    const setupMode = setup?.args?.indexOf("argv") ?? -1;
    const setupCommand = JSON.parse(setup?.args?.[setupMode + 1] ?? "[]") as string[];
    expect(setupCommand[0]).toBe(
      join(
        root,
        ".patchproof-venv",
        process.platform === "win32" ? "Scripts" : "bin",
        process.platform === "win32" ? "python.exe" : "python",
      ),
    );

    const targeted = await adapter.targetedTestPlan(
      {
        id: "tests/test_value.py::test_value",
        file: "tests/test_value.py",
        displayName: "test_value",
        changeKind: "added",
        granularity: "case",
        changedRanges: [{ startLine: 1, endLine: 2 }],
        selectionReason: "added",
        diagnostics: [],
      },
      context,
    );
    expect(targeted.env?.VIRTUAL_ENV).toBe(join(root, ".patchproof-venv"));
    expect(targeted.env?.TEMP).toBe(join(root, ".patchproof-tmp"));
    expect(targeted.env?.TMP).toBe(join(root, ".patchproof-tmp"));
    expect(targeted.env?.TMPDIR).toBe(join(root, ".patchproof-tmp"));
    expect(targeted.env?.PATH?.split(process.platform === "win32" ? ";" : ":")[0]).toContain(
      ".patchproof-venv",
    );
    expect(targeted.executable).toBe(
      join(
        root,
        ".patchproof-venv",
        process.platform === "win32" ? "Scripts" : "bin",
        process.platform === "win32" ? "python.exe" : "python",
      ),
    );
    expect(targeted.display).toBe("python -m pytest -q tests/test_value.py::test_value");
  });
});

it("bounds parameter call observations and rejects unreliable evidence", () => {
  const target = {
    id: "test_value.py::test_value",
    file: "test_value.py",
    displayName: "test_value",
    granularity: "case" as const,
    changeKind: "added" as const,
    selectionReason: "added",
    changedRanges: [],
    diagnostics: [],
  };
  const record = (calls: unknown, errors: unknown = []) => ({
    stdout: "PATCHPROOF_PYTEST " + JSON.stringify({ calls, errors }),
    stderr: "",
    exitCode: 1,
    signal: null,
    timedOut: false,
    interrupted: false,
  });
  const calls = Array.from({ length: 25 }, (_, i) => [
    target.id + "[private-" + i + "]",
    "assertion",
  ]);
  const summary = pytestCaseSummary(record(calls), target);
  expect(summary).toEqual({ total: 25, outcomes: Array(20).fill("assertion") });
  expect(JSON.stringify(summary)).not.toContain("private-");
  for (const raw of [
    record([calls[0], calls[0]]),
    record([["sibling[private]", "assertion"]]),
    record([null]),
    record([[target.id + "[x]", "invalid"]]),
    record([[target.id + "[x]", "exception", "RuntimeError"]]),
    record(calls, ["fixture"]),
    record([]),
    { ...record(calls), exitCode: 0 },
    { ...record(calls), truncated: true },
    { ...record(calls), timedOut: true },
    { ...record(calls), interrupted: true },
    { ...record(calls), signal: "SIGTERM" },
    { ...record(calls), stdout: "PATCHPROOF_PYTEST invalid" },
    { ...record(calls), stderr: record(calls).stdout },
  ])
    expect(pytestCaseSummary(raw, target)).toBeUndefined();
  expect(pytestCaseSummary(record(calls), { ...target, granularity: "file" })).toBeUndefined();
});
