import { describe, expect, it } from "vitest";
import {
  commandFromTemplate,
  type DiscoveredTest,
  type WorktreeContext,
  type ProcessEvidence,
} from "@patchproof/adapter-api";
import { JavaScriptAdapter } from "@patchproof/adapter-javascript";
import { PythonAdapter, verifiedReplays } from "@patchproof/adapter-python";
import {
  groupFailureRules,
  matchPytestExceptions,
  planTargets,
  verifyTargets,
} from "../src/outcome.js";
import { redactText } from "../src/privacy.js";
const context: WorktreeContext = {
  worktreeRoot: "/run",
  repositoryRoot: "/repo",
  projectRoot: ".",
  role: "base",
  configuration: { include: [], exclude: [], support: [] },
};
const test: DiscoveredTest = {
  id: "price.test.js::price",
  file: "price.test.js",
  displayName: "price",
  granularity: "case",
  changeKind: "added",
  changedRanges: [],
  diagnostics: [],
  selectionReason: "added",
};
const ok = { fullName: "price", status: "passed" };
const fail = { ...ok, status: "failed", failureMessages: ["AssertionError: wrong"] };
const raw = (stdout: string, exitCode = 0) => ({
  stdout,
  exitCode,
  signal: null,
  stderr: "",
  timedOut: false,
  interrupted: false,
});
const js = (cases: unknown[], exit = 0, name = "/run/price.test.js", success = exit === 0) =>
  new JavaScriptAdapter().normalize(
    raw(JSON.stringify({ success, testResults: [{ name, assertionResults: cases }] }), exit),
    "test",
    test,
    context,
  );
describe("framework evidence", () => {
  it.each([
    ["empty", []],
    ["skipped", [{ ...ok, status: "skipped" }]],
    ["sibling", [{ ...ok, fullName: "price plus" }]],
    ["duplicate", [ok, ok]],
    ["extra", [ok, { ...ok, fullName: "extra" }]],
  ] as const)("rejects %s results", (_, cases) =>
    expect(js([...cases])).toBe("infrastructure_failure"),
  );
  it("requires the correct file, even when a suffix matches", () => {
    expect(js([ok], 0, "/run/sub/price.test.js")).toBe("infrastructure_failure");
    expect(js([ok], 0, "[REDACTED]/price.test.js")).toBe("pass");
  });
  it("rejects inconsistent exit codes and runtime errors", () => {
    expect(js([ok], 1, undefined, true)).toBe("infrastructure_failure");
    expect(js([fail], 0, undefined, false)).toBe("infrastructure_failure");
    expect(js([{ ...fail, failureMessages: ["TypeError: wrong"] }], 1)).toBe(
      "infrastructure_failure",
    );
    expect(js([fail], 1)).toBe("assertion_failure");
    expect(js([{ ...fail, failureDetails: [{ matcherResult: { pass: false } }] }], 1)).toBe(
      "assertion_failure",
    );
  });
  it("requires complete runner data", () => {
    const adapter = new JavaScriptAdapter();
    for (const r of [raw("0 passed"), raw('{"success":true}'), { ...raw(""), truncated: true }]) {
      expect(adapter.normalize(r, "test", test, context)).toBe("infrastructure_failure");
    }
  });
  it("promotes dynamic and file-only targets to a single file", () => {
    const other = { ...test, id: "price.test.js::other" };
    expect(planTargets([test, { ...other, parameterized: true }], context)).toMatchObject([
      { granularity: "file" },
    ]);
    expect(
      planTargets([test, other], {
        ...context,
        configuration: { ...context.configuration, targetedTest: ["node", "run", "{test_file}"] },
      }),
    ).toHaveLength(1);
    expect(planTargets([test, other], context)).toHaveLength(2);
  });
  it("refuses unsafe substitution but preserves exact array arguments", () => {
    expect(() => commandFromTemplate("node run {test_id}", { test_id: "price (v2)" })).toThrow(
      /argument array/,
    );
    expect(
      commandFromTemplate(["node", "run", "{test_id}"], { test_id: "price (v2)" }).args,
    ).toEqual(["run", "price (v2)"]);
  });
  it("redacts escaped Windows paths in JSON", () => {
    const root = "C:\\Users\\private-user\\project";
    expect(
      redactText(JSON.stringify({ path: root + "\\test" }), { repositoryRoot: root }),
    ).not.toContain("private-user");
  });
  it("keeps mixed runtime errors and assertions inconclusive in text suites", () => {
    const py = new PythonAdapter();
    for (const e of ["TypeError", "hypothesis.errors.FailedHealthCheck", "module.SomeException"]) {
      expect(
        py.normalize(
          raw("E    assert False\nE    " + e + ": other problem", 1),
          "suite",
          undefined,
          context,
        ),
      ).toBe("infrastructure_failure");
    }
    expect(
      py.normalize(raw("E    AssertionError: wrong value", 1), "suite", undefined, context),
    ).toBe("assertion_failure");
  });
  it("accepts suites with executed and skipped pytest cases", () => {
    const py = new PythonAdapter();
    expect(py.normalize(raw("12 passed, 1 skipped"), "suite", undefined, context)).toBe("pass");
    expect(py.normalize(raw("1 skipped"), "suite", undefined, context)).toBe(
      "infrastructure_failure",
    );
  });
  const node = "test_price.py::test_negative";
  const target = { ...test, id: node, file: "test_price.py" };
  const output = (calls: string[][], errors: string[] = []) =>
    "PATCHPROOF_PYTEST " + JSON.stringify({ calls, errors });
  it("distinguishes pytest call assertions from runtime and fixture failures", () => {
    const verdict = (calls: string[][], errors: string[] = [], exit = 1) =>
      new PythonAdapter().normalize(raw(output(calls, errors), exit), "test", target, context);
    expect(verdict([[node, "assertion"]])).toBe("assertion_failure");
    expect(verdict([[node, "other"]])).toBe("infrastructure_failure");
    expect(verdict([[node, "pass"]], [node])).toBe("infrastructure_failure");
    expect(verdict([[node + "[one]", "pass"]], [], 0)).toBe("pass");
    expect(verdict([[node + "2", "pass"]], [], 0)).toBe("infrastructure_failure");
    expect(verdict([], [], 0)).toBe("infrastructure_failure");
  });
  it("requires every expected suite exception with exact controls and no additional failures", () => {
    const adapter = new PythonAdapter();
    const rule = {
      type: "TypeError",
      message: "known",
      source: "src/test.py:14",
      jsonschemaReplay: {
        validator: "Draft7Validator",
        schema: "{}",
        instance: "[]",
        validInstance: "[]",
        keyword: "additionalItems",
      },
    } as const;
    const failure = [node, "exception", rule.type, rule.message];
    const invalid = "infrastructure_failure";
    function classify(
      calls: string[][],
      role: "base" | "head" = "base",
      verified: string[][] = [[node, role]],
      errors: string[] = [],
    ) {
      return adapter.normalize(
        raw(
          "PATCHPROOF_PYTEST " + JSON.stringify({ calls, errors, verified }),
          role === "base" ? 1 : 0,
        ),
        "suite",
        undefined,
        {
          ...context,
          role,
          configuration: { ...context.configuration, expectedSuiteFailures: { [node]: rule } },
        },
      );
    }
    expect(classify([failure])).toBe("test_exception");
    expect(classify([[node, "pass"]], "head")).toBe("pass");
    expect(classify([[node, "pass"]])).toBe(invalid);
    expect(classify([failure], "head")).toBe(invalid);
    expect(classify([failure], "base", [])).toBe(invalid);
    expect(classify([failure], "base", [[node, "head"]])).toBe(invalid);
    expect(classify([failure], "base", undefined, ["fixture"])).toBe(invalid);
    expect(classify([[node, "exception", rule.type, "different"]])).toBe(invalid);
    expect(classify([failure, ["other", "exception", rule.type, rule.message]])).toBe(invalid);
    expect(classify([failure, ["other", "assertion"]])).toBe(invalid);
    expect(classify([["other", "pass"]], "head")).toBe(invalid);
    expect(
      classify(
        [
          [node, "pass"],
          [node, "pass"],
        ],
        "head",
      ),
    ).toBe(invalid);
  });
  it("requires one verified control per exact node on the correct side", () => {
    function verified(rows: unknown, ids = [node]) {
      return verifiedReplays(
        { stdout: "PATCHPROOF_PYTEST " + JSON.stringify({ verified: rows }), stderr: "" },
        ids,
        "base",
      );
    }
    const row = [node, "base"];
    expect(verified([row])).toBe(true);
    expect(verified(undefined)).toBe(false);
    expect(verified([[node, "head"]])).toBe(false);
    expect(verified([[node + "[other]", "base"]])).toBe(false);
    expect(verified([row, row], [node, node + "[other]"])).toBe(false);
    expect(verified([null])).toBe(false);
  });

  it("rejects controlled rules for custom commands and file targets", () => {
    const rule = { type: "TypeError", message: "failure", source: "lib.py:10" };
    expect(() => groupFailureRules([target], { [node]: rule }, false)).toThrow(/built-in pytest/);
    expect(() =>
      groupFailureRules([{ ...target, granularity: "file" }], { [node]: rule }, true),
    ).toThrow(/built-in pytest/);
  });

  it("requires exact exceptions for every failing runtime ID", () => {
    const first = node + "[United State of America-US]";
    const second = node + "[Canda-CA]";
    const a = { type: "LookupError", message: "united state of america" };
    const b = { type: "LookupError", message: "canda" };
    const calls = [
      [first, "exception", a.type, a.message],
      [second, "exception", b.type, b.message],
    ];
    const adapter = new PythonAdapter();
    const evidence = (rows: string[][]): ProcessEvidence => {
      const result = raw(output(rows), 1);
      return {
        ...result,
        outcome: adapter.normalize(result, "test", target, context),
        command: { display: "pytest" },
        startedAt: "",
        cwdRole: "base",
        durationMs: 1,
        truncated: false,
      };
    };
    const base = evidence(calls);
    expect(base.outcome).toBe("test_exception");
    const check = (rules: Record<string, typeof a>, run = base) =>
      matchPytestExceptions(run, groupFailureRules([target], rules, true).get(node)).status;
    expect(check({})).toBe("inconclusive");
    expect(check({ [node]: a }, evidence([[node, "exception", a.type, a.message]]))).toBe("proven");
    expect(check({ [first]: a, [second]: b })).toBe("proven");
    expect(check({ [first]: a })).toBe("not_proven");
    expect(check({ [first]: b, [second]: a })).toBe("not_proven");
    expect(check({ [first]: a, [second]: { ...b, type: "ValueError" } })).toBe("not_proven");
    expect(check({ [first]: a, [second]: { ...b, message: "CandA" } })).toBe("not_proven");
    expect(check({ [node]: a })).toBe("not_proven");
    expect(() => check({ [first]: a, [node]: b })).toThrow(/either/);
    expect(() => groupFailureRules([target], { [first]: a }, false)).toThrow(/undiscovered/);
  });

  it("rejects incomplete, mixed, fixture, custom and file exception evidence", () => {
    const calls = [[node, "exception", "LookupError", "canda"]];
    const result = raw(output(calls), 1);
    const adapter = new PythonAdapter();
    for (const run of [
      { ...result, truncated: true },
      raw(output(calls, [node]), 1),
      raw(output([...calls, [node + "[b]", "assertion"]]), 1),
      raw(output([[node, "exception"]]), 1),
      raw(output(calls), 0),
    ]) {
      expect(adapter.normalize(run, "test", target, context)).toBe("infrastructure_failure");
    }
    expect(
      adapter.normalize(
        result,
        "test",
        { ...target, granularity: "file", id: target.file },
        context,
      ),
    ).toBe("infrastructure_failure");
    expect(
      adapter.normalize(result, "test", target, {
        ...context,
        configuration: { ...context.configuration, targetedTest: "pytest" },
      }),
    ).toBe("infrastructure_failure");
  });
  it("requires the same runtime parameters on head", () => {
    const run = (id: string): ProcessEvidence => ({
      command: { display: "pytest" },
      cwdRole: "base",
      startedAt: "",
      durationMs: 1,
      exitCode: 0,
      signal: null,
      outcome: "pass",
      stdout: output([[id, "pass"]]),
      stderr: "",
      truncated: false,
    });
    expect(verifyTargets(run(node + "[a]"), run(node + "[b]"), target, context)?.code).toBe(
      "PP_TARGET_MISMATCH",
    );
    expect(verifyTargets(run(node), run(node), target, context)).toBeUndefined();
    expect(
      verifyTargets(run(node), run(node), target, {
        ...context,
        configuration: { ...context.configuration, targetedTest: "run" },
      })?.code,
    ).toBe("PP_TARGET_UNSCOPED");
  });
});
