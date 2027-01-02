import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { JavaScriptAdapter } from "../src/index.js";
import { runnerPattern } from "../src/results.js";

describe("JavaScript adapter", () => {
  it("detects Vitest and discovers a changed case", async () => {
    const root = await mkdtemp(join(tmpdir(), "patchproof-js-"));
    await mkdir(join(root, "tests"));
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({ devDependencies: { vitest: "^3.0.0" } }),
    );
    await writeFile(
      join(root, "tests", "value.test.ts"),
      "import { test, expect } from 'vitest';\ntest('boundary', () => expect(1).toBe(2));\n",
    );
    const adapter = new JavaScriptAdapter();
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
            path: "tests/value.test.ts",
            addedLines: [1, 2],
            changedRanges: [{ startLine: 1, endLine: 2 }],
          },
        ],
      },
    );
    expect(tests[0]).toMatchObject({
      displayName: "boundary",
      granularity: "case",
      sourceRange: { startLine: 2, endLine: 2 },
    });
  });

  it("selects edits inside nested and table-driven test bodies", async () => {
    const root = await mkdtemp(join(tmpdir(), "patchproof-js-spans-"));
    await mkdir(join(root, "tests"));
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({ devDependencies: { jest: "^30.0.0" } }),
    );
    await writeFile(
      join(root, "tests", "value.test.ts"),
      [
        "describe('math', () => {",
        "  test.each([[1, 2]])('adds %s', (a, b) => {",
        "    const result = a + b;",
        "    expect(result).toBe(3);",
        "  });",
        "});",
      ].join("\n"),
    );
    const tests = await new JavaScriptAdapter().discoverTests(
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
            path: "tests/value.test.ts",
            addedLines: [4],
            changedRanges: [{ startLine: 4, endLine: 4 }],
          },
        ],
      },
    );
    expect(tests[0]).toMatchObject({
      displayName: "math > adds %s",
      granularity: "case",
      selectionReason: "Changed lines overlap the test's source span.",
    });
  });

  it("treats module errors as infrastructure failures", () => {
    const adapter = new JavaScriptAdapter();
    expect(
      adapter.normalize(
        {
          exitCode: 1,
          signal: null,
          stdout: "",
          stderr: "Error: Cannot find module 'missing'",
          timedOut: false,
          interrupted: false,
        },
        "test",
      ),
    ).toBe("infrastructure_failure");
  });

  it("uses structured Jest and Vitest output conservatively", () => {
    const adapter = new JavaScriptAdapter();
    expect(
      adapter.normalize(
        {
          exitCode: 1,
          signal: null,
          stdout: JSON.stringify({
            success: false,
            numFailedTests: 1,
            testResults: [
              {
                assertionResults: [
                  { status: "failed", failureMessages: ["AssertionError: wrong value"] },
                ],
              },
            ],
          }),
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
          exitCode: 1,
          signal: null,
          stdout: JSON.stringify({
            success: false,
            numFailedTests: 0,
            numFailedTestSuites: 1,
            testResults: [{ status: "failed", message: "Unable to load config" }],
          }),
          stderr: "",
          timedOut: false,
          interrupted: false,
        },
        "test",
      ),
    ).toBe("infrastructure_failure");
  });

  it("extracts one structured assertion reason without exposing stack text", () => {
    const adapter = new JavaScriptAdapter();
    const observed = adapter.extractFailureReason?.(
      {
        command: { executable: "vitest", display: "vitest" },
        cwdRole: "base",
        startedAt: "2026-01-01T00:00:00.000Z",
        durationMs: 1,
        exitCode: 1,
        signal: null,
        outcome: "assertion_failure",
        stdout: JSON.stringify({
          testResults: [
            {
              assertionResults: [
                {
                  status: "failed",
                  failureDetails: [
                    { name: "AssertionError", message: "expected 2 but got 1\n    at test.ts:4" },
                  ],
                },
              ],
            },
          ],
        }),
        stderr: "",
        truncated: false,
      },
      {
        id: "value.test.ts::value",
        file: "value.test.ts",
        displayName: "value",
        changeKind: "added",
        granularity: "case",
        changedRanges: [{ startLine: 1, endLine: 4 }],
        selectionReason: "added",
        diagnostics: [],
      },
    );
    expect(observed).toEqual({
      status: "available",
      type: "AssertionError",
      message: "expected 2 but got 1",
    });
  });

  it("selects and matches Vitest titles with combining accents and regex punctuation without crediting a neighbor", async () => {
    const root = await mkdtemp(join(tmpdir(), "patchproof-js-unicode-"));
    await mkdir(join(root, "tests"));
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({ devDependencies: { vitest: "^3.0.0" } }),
    );
    const source = [
      'describe("cafe\\u0301 (USD)", () => {',
      '  test("refund [1] + (tax)?", () => expect(1).toBe(1));',
      '  test("refund [1] + (tax)? [extra]", () => expect(2).toBe(2));',
      "});",
    ].join("\n");
    await writeFile(join(root, "tests", "unicode.test.ts"), source);

    const adapter = new JavaScriptAdapter();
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
            status: "modified",
            path: "tests/unicode.test.ts",
            addedLines: [3],
            changedRanges: [{ startLine: 3, endLine: 3 }],
          },
        ],
      },
    );
    expect(tests).toHaveLength(1);
    const selected = tests[0]!;
    expect(selected.id).toBe(
      "tests/unicode.test.ts::cafe\u0301 (USD) > refund [1] + (tax)? [extra]",
    );
    expect(selected.nameParts).toEqual(["cafe\u0301 (USD)", "refund [1] + (tax)? [extra]"]);

    const plan = await adapter.targetedTestPlan(selected, {
      repositoryRoot: root,
      worktreeRoot: root,
      projectRoot: ".",
      configuration: { include: [], exclude: [], support: [] },
      baseSha: "base",
      headSha: "head",
      role: "head",
    });
    const pattern = runnerPattern(selected);
    expect(plan.args).toEqual([
      "--no-install",
      "vitest",
      "run",
      "--reporter=json",
      "tests/unicode.test.ts",
      "-t",
      pattern,
    ]);
    const selectorRegex = new RegExp(pattern);
    expect(selectorRegex.test("cafe\u0301 (USD) refund [1] + (tax)? [extra]")).toBe(true);
    expect(selectorRegex.test("cafe\u0301 (USD) refund [1] + (tax)?")).toBe(false);
    expect(selectorRegex.test("caf\u00e9 (USD) refund [1] + (tax)? [extra]")).toBe(false);

    const context = {
      repositoryRoot: root,
      worktreeRoot: root,
      projectRoot: ".",
      configuration: { include: [], exclude: [], support: [] },
      baseSha: "base",
      headSha: "head",
      role: "head" as const,
    };
    const makeResult = (ancestorTitles: string[], title: string) => ({
      exitCode: 0,
      signal: null,
      stdout: JSON.stringify({
        success: true,
        numPassedTests: 1,
        numFailedTests: 0,
        testResults: [
          {
            name: "tests/unicode.test.ts",
            status: "passed",
            assertionResults: [
              {
                ancestorTitles,
                title,
                fullName: [...ancestorTitles, title].join(" "),
                status: "passed",
              },
            ],
          },
        ],
      }),
      stderr: "",
      timedOut: false,
      interrupted: false,
    });
    expect(
      adapter.normalize(
        makeResult(["cafe\u0301 (USD)"], "refund [1] + (tax)? [extra]"),
        "test",
        selected,
        context,
      ),
    ).toBe("pass");
    expect(
      adapter.normalize(
        makeResult(["cafe\u0301 (USD)"], "refund [1] + (tax)?"),
        "test",
        selected,
        context,
      ),
    ).toBe("infrastructure_failure");
    expect(
      adapter.normalize(
        makeResult(["caf\u00e9 (USD)"], "refund [1] + (tax)? [extra]"),
        "test",
        selected,
        context,
      ),
    ).toBe("infrastructure_failure");
  });
});
