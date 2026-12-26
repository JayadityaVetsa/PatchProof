import assert from "node:assert/strict";
import { parse } from "yaml";
import { execFile } from "node:child_process";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { runShim, temporaryDirectory, workspace } from "./package-tools.mjs";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);
const cli = process.argv[2];
if (!cli) throw new Error("Usage: node scripts/acceptance.mjs <patchproof executable>");

await temporaryDirectory("patchproof-cli-acceptance-", async (root) => {
  const executable = resolve(cli);
  const runCli = (args, options) =>
    executable.endsWith(".cjs")
      ? exec(process.execPath, [executable, ...args], options)
      : runShim(executable, args, options);
  await exec("git", ["init", "-b", "main"], { cwd: root });
  await exec("git", ["config", "user.email", "fixture@example.com"], { cwd: root });
  await exec("git", ["config", "user.name", "Fixture"], { cwd: root });
  await mkdir(join(root, "tests"));
  const workflow = join(root, ".github", "workflows", "patchproof.yml");
  await runCli(["init"], { cwd: join(root, "tests") });
  const source = await readFile(workflow, "utf8");
  const config = parse(source);
  assert.equal(config.on, "pull_request");
  assert.deepEqual(config.permissions, { contents: "read" });
  const [checkout, action] = config.jobs.patchproof.steps;
  assert.equal(checkout.with["fetch-depth"], 0);
  assert.equal(checkout.with["persist-credentials"], false);
  assert.match(action.uses, /^JayadityaVetsa\/PatchProof@[a-f0-9]{40}$/);
  await assert.rejects(runCli(["init"], { cwd: root }), /already exists/);
  assert.equal(await readFile(workflow, "utf8"), source);
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({ type: "module", devDependencies: { vitest: "^3.0.0" } }),
  );
  await writeFile(join(root, "implementation.txt"), "buggy\n");
  await writeFile(
    join(root, "run-test.mjs"),
    "import{readFileSync,existsSync}from'node:fs';if(!existsSync(process.argv[2]))process.exit(2);if(readFileSync('implementation.txt','utf8').trim()==='buggy'){console.error('AssertionError: expected fixed but got buggy');process.exit(1)}\n",
  );
  await writeFile(join(root, "suite.mjs"), "process.exit(0)\n");
  await writeFile(
    join(root, ".patchproof.yml"),
    [
      "version: 1",
      "adapter: javascript",
      "execution:",
      '  setup: [node, "-e", ""]',
      '  targetedTest: [node, run-test.mjs, "{test_file}"]',
      "  suite: [node, suite.mjs]",
      "  timeoutSeconds: 10",
      "  suiteTimeoutSeconds: 10",
      "tests:",
      '  include: ["**/*.test.js"]',
    ].join("\n"),
  );
  await writeFile(join(root, "tests", "unchanged.test.js"), "test('existing', () => {});\n");
  await exec("git", ["add", "."], { cwd: root });
  await exec("git", ["commit", "-m", "base"], { cwd: root });
  const base = (
    await exec("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" })
  ).stdout.trim();
  await writeFile(join(root, "implementation.txt"), "fixed\n");
  await writeFile(
    join(root, "tests", "regression.test.js"),
    "import { test, expect } from 'vitest';\ntest('fixed behavior', () => expect(true).toBe(true));\n",
  );
  await exec("git", ["add", "."], { cwd: root });
  await exec("git", ["commit", "-m", "fix with regression test"], { cwd: root });
  const head = (
    await exec("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" })
  ).stdout.trim();

  const { stdout: inspectionOutput } = await runCli(
    ["inspect", "--base", base, "--head", head, "--format", "json"],
    { cwd: root, encoding: "utf8", maxBuffer: 10 * 1024 * 1024 },
  );
  const inspection = JSON.parse(inspectionOutput);
  if (
    inspection.tests?.[0]?.id !== "tests/regression.test.js" ||
    inspection.tests?.[0]?.granularity !== "file" ||
    inspection.repository?.root !== "<repository>"
  ) {
    throw new Error(`Acceptance inspection failed.\n${inspectionOutput}`);
  }
  const { stdout, stderr } = await runCli(
    ["check", "--base", base, "--head", head, "--yes", "--format", "json", "--quiet"],
    { cwd: root, encoding: "utf8", maxBuffer: 10 * 1024 * 1024 },
  );
  const report = JSON.parse(stdout);
  if (report.aggregate !== "proven" || report.tests?.[0]?.status !== "proven") {
    throw new Error(`Acceptance proof failed.\n${stdout}\n${stderr}`);
  }

  // The same unchanged test is opted into both inspect and replay. The
  // changed regression file must not be added to this targeted comparison.
  const explicit = [
    "--base",
    base,
    "--head",
    head,
    "--test",
    "tests/unchanged*.js",
    "--format",
    "json",
  ];
  for (const command of ["inspect", "check"]) {
    const args = command === "check" ? ["--yes", "--quiet"] : [];
    const result = JSON.parse(
      (await runCli([command, ...explicit, ...args], { cwd: root, encoding: "utf8" })).stdout,
    );
    assert.deepEqual(
      result.tests.map((test) => test.id),
      ["tests/unchanged.test.js"],
    );
    if (command === "inspect") assert.equal(result.tests[0].changeKind, "unchanged");
    else assert.equal(result.aggregate, "proven");
  }

  // Keep reports and the simulated runner state outside the comparison repository.
  await temporaryDirectory("PatchProof runner ", async (directory) => {
    const input = join(directory, "report.json");
    const output = join(directory, "report.html");
    await writeFile(input, stdout);
    await runCli(["report", input, "--output", output], { cwd: root });
    if (!/<html/i.test(await readFile(output, "utf8")))
      throw new Error("Expected a standalone HTML report.");
    await runCli(["demo", "--output", join(directory, "demo.html")], { cwd: root });

    // A PR base can advance after branching. The Action must use the fork point,
    // even with the base checkout active and a synthetic GitHub merge SHA.
    await exec("git", ["switch", "-c", "advanced", base], { cwd: root });
    await exec("git", ["commit", "--allow-empty", "-m", "main advanced"], { cwd: root });
    const advanced = (await exec("git", ["rev-parse", "HEAD"], { cwd: root })).stdout.trim();
    const event = join(directory, "event.json");
    const outputs = join(directory, "outputs.txt");
    const summary = join(directory, "summary.md");
    await writeFile(
      event,
      JSON.stringify({ pull_request: { base: { sha: advanced }, head: { sha: head } } }),
    );
    await writeFile(outputs, "");
    await writeFile(summary, "");
    await exec(
      process.execPath,
      [join(workspace, "packages", "github-action", "dist", "index.js")],
      {
        cwd: root,
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: event,
          GITHUB_SHA: "synthetic",
          GITHUB_OUTPUT: outputs,
          GITHUB_STEP_SUMMARY: summary,
          RUNNER_TEMP: directory,
          INPUT_BASE: "",
          INPUT_HEAD: "",
          INPUT_CONFIG: ".patchproof.yml",
          INPUT_ADAPTER: "javascript",
          "INPUT_UPLOAD-REPORT": "false",
          "INPUT_FAIL-ON": "non-proven",
        },
      },
    );
    const actionOutputs = await readFile(outputs, "utf8");
    const reportPath = /^report-path<<[^\n]+\n([^\r\n]+)/m.exec(actionOutputs)?.[1];
    if (!reportPath || !/^status<<[^\n]+\nproven\r?$/m.test(actionOutputs))
      throw new Error("Bundled Action failed to emit proof outputs.");
    const action = JSON.parse(await readFile(reportPath, "utf8"));
    if (
      action.repository.baseSha !== base ||
      action.repository.headSha !== head ||
      action.aggregate !== "proven"
    )
      throw new Error("Bundled Action selected incorrect PR revisions.");
    if (!(await readFile(summary, "utf8")).includes("PROVEN"))
      throw new Error("Action summary missing verdict.");
    if ((await exec("git", ["status", "--porcelain"], { cwd: root })).stdout.trim())
      throw new Error("Action dirtied the checkout.");
  });
});
