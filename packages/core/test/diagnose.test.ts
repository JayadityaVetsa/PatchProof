import { expect, it } from "vitest";
import { explainRun } from "../src/diagnose.js";
const pass = {
  outcome: "pass",
  exitCode: 0,
  truncated: false,
  signal: null,
  stdout: "",
  stderr: "",
} as const;
const error = { ...pass, outcome: "infrastructure_failure", exitCode: 1 } as const;
it.each([
  ["SuiteNotFound: private-name", 2, "TEST_DATA"],
  ["hypothesis.errors.FailedHealthCheck: private-name", 1, "PROPERTY_TEST"],
  ["'yield' keyword is allowed in fixtures, but not in tests", 2, "GENERATOR"],
  ["_queue.Empty: private-name", 1, "EVENT_TIMEOUT"],
  ["ModuleNotFoundError: private-name", 1, "IMPORT"],
  ["'trio' not found in `markers` configuration option", 2, "CONFIG"],
  ["'trio' not found in markers configuration option", 2, "CONFIG"],
  ["ERROR collecting tests/foo", 2, "COLLECTION"],
  ["1 skipped", 0, "SKIPPED"],
  ["E    ValueError: private-name", 1, "EXCEPTION"],
  ["unknown", 1, "EVIDENCE"],
] as const)("offers a safe hint for %s", (stderr, exitCode, reason) => {
  const hints = explainRun("target", { ...error, stderr, exitCode }, pass);
  expect(hints[0]?.code).toBe("PP_TARGET_" + reason);
  expect(JSON.stringify(hints)).not.toContain("private-name");
});
it("groups both sides and distinguishes timeout from missing evidence", () => {
  expect(explainRun("suite", error, error)).toHaveLength(1);
  expect(explainRun("suite", error, error)[0]?.summary).toContain("Base and head");
  expect(
    explainRun("suite", { ...error, outcome: "timeout" }, { ...error, truncated: true }).map(
      (h) => h.code,
    ),
  ).toEqual(["PP_SUITE_TIMEOUT", "PP_SUITE_TRUNCATED"]);
  expect(explainRun("target", { ...pass, signal: "SIGTERM" }, pass)[0]?.code).toBe(
    "PP_TARGET_INTERRUPTED",
  );
  expect(
    explainRun(
      "target",
      { ...pass, outcome: "assertion_failure", stdout: "ModuleNotFoundError" },
      pass,
    ),
  ).toEqual([]);
});
