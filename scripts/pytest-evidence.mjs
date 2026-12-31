import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { temporaryDirectory } from "./package-tools.mjs";
import {
  PythonAdapter,
  pytestExceptions,
  pytestCaseSummary,
} from "../packages/adapter-python/dist/index.js";

import { classifyTest } from "../packages/core/dist/index.js";

// Exercise the exact in-memory plugin in a Python with pytest already installed.
// The separate package acceptance test covers creation of the two environments.
await temporaryDirectory("patchproof pytest ", async (root) => {
  const file = "test_evidence.py";
  await writeFile(
    join(root, file),
    [
      "import os, pytest",
      "def check_case(case):",
      "    if os.environ.get('PP_FIXTURE_HEAD') == '1': return",
      "    if case == 'private-assertion': assert 1 == 2",
      "    raise RuntimeError('private-exception')",
      "@pytest.mark.parametrize('case', ['private-assertion', 'private-exception'])",
      "def test_mixed_forward(case): check_case(case)",
      "@pytest.mark.parametrize('case', ['private-exception', 'private-assertion'])",
      "def test_mixed_reverse(case): check_case(case)",
      "@pytest.mark.parametrize('case', ['private-assertion'])",
      "def test_assertion_control(case): check_case(case)",
      "def test_pass(): assert 2 == 2",
      "def test_assertion(): assert 1 == 2",
      "def test_error(): raise TypeError('broken setup')",
      "def test_import(): raise ImportError('unavailable')",
      "@pytest.mark.parametrize('query', ['canda', 'united state of america'])",
      "def test_lookup(query): raise LookupError(query)",
      "def test_missing_exception():",
      "    with pytest.raises(ValueError): pass",
      "def test_faked_message(): pytest.fail('DID NOT RAISE ValueError')",
      "def test_skip(): pytest.skip('not supported')",
      "@pytest.fixture",
      "def broken(): assert False",
      "def test_fixture(broken): assert True",
      "@pytest.mark.parametrize('x', [1,2])",
      "def test_parameters(x): assert x > 0",
    ].join("\n"),
  );
  const context = {
    repositoryRoot: root,
    projectRoot: ".",
    worktreeRoot: root,
    role: "head",
    configuration: { include: [], exclude: [], support: [] },
  };
  const adapter = new PythonAdapter();
  for (const [name, expected] of Object.entries({
    pass: "pass",
    assertion: "assertion_failure",
    error: "test_exception",
    lookup: "test_exception",
    import: "infrastructure_failure",
    missing_exception: "assertion_failure",
    faked_message: "infrastructure_failure",
    skip: "infrastructure_failure",
    fixture: "infrastructure_failure",
    parameters: "pass",
  })) {
    const displayName = "test_" + name;
    const target = { id: file + "::" + displayName, file, displayName, granularity: "case" };
    const plan = await adapter.targetedTestPlan(target, context);
    const run = spawnSync(process.env.PATCHPROOF_PYTHON || "python", plan.args, {
      cwd: root,
      encoding: "utf8",
      timeout: 30000,
      env: { ...process.env, PYTEST_DISABLE_PLUGIN_AUTOLOAD: "1" },
    });
    if (run.error) throw run.error;
    if (name === "lookup") {
      assert.deepEqual(pytestExceptions(run.stdout), [
        [target.id + "[canda]", "exception", "LookupError", "canda"],
        [
          target.id + "[united state of america]",
          "exception",
          "LookupError",
          "united state of america",
        ],
      ]);
    }
    assert.equal(
      adapter.normalize(
        { ...run, exitCode: run.status, timedOut: false, interrupted: false },
        "test",
        target,
        context,
      ),
      expected,
      name + "\n" + run.stdout + "\n" + run.stderr,
    );
  }
  for (const [name, outcomes, expected] of [
    ["mixed_forward", ["assertion", "exception"], "inconclusive"],
    ["mixed_reverse", ["exception", "assertion"], "inconclusive"],
    ["assertion_control", ["assertion"], "proven"],
  ]) {
    const displayName = "test_" + name;
    const target = { id: file + "::" + displayName, file, displayName, granularity: "case" };
    const plan = await adapter.targetedTestPlan(target, context);
    const verdicts = [];
    for (const role of ["base", "head"]) {
      const run = spawnSync(process.env.PATCHPROOF_PYTHON || "python", plan.args, {
        cwd: root,
        encoding: "utf8",
        timeout: 30000,
        env: {
          ...process.env,
          PYTEST_DISABLE_PLUGIN_AUTOLOAD: "1",
          PP_FIXTURE_HEAD: role === "head" ? "1" : "0",
        },
      });
      if (run.error) throw run.error;
      const raw = { ...run, exitCode: run.status, timedOut: false, interrupted: false };
      verdicts.push(adapter.normalize(raw, "test", target, { ...context, role }));
      const summary = pytestCaseSummary(raw, target);
      assert.deepEqual(summary, {
        total: outcomes.length,
        outcomes: role === "base" ? outcomes : outcomes.map(() => "pass"),
      });
      assert.ok(!JSON.stringify(summary).includes("private-"));
    }
    assert.equal(classifyTest(...verdicts), expected);
  }
  console.log("Ten real pytest evidence checks and three two-revision parameter controls passed.");
});
