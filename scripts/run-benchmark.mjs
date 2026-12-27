import { executionFor } from "./benchmark-environments.mjs";
import { cases as loadCases } from "./community-cases.mjs";
import { spawn } from "node:child_process";
import { readFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { stringify } from "yaml";

const root = resolve(import.meta.dirname, "..");
const { values } = parseArgs({
  options: {
    case: { type: "string" },
    mode: { type: "string", default: "inspect" },
    cli: { type: "string", default: join(root, "packages", "cli", "dist", "cli.cjs") },
    "output-dir": { type: "string", default: join(root, "artifacts", "benchmark") },
  },
});
if (!["inspect", "check"].includes(values.mode)) {
  throw new Error("--mode must be inspect or check.");
}

const suiteReplays = JSON.parse(
  await readFile(join(root, "benchmarks", "suite-replays.json"), "utf8"),
);
const replays = JSON.parse(
  await readFile(join(root, "benchmarks", "controlled-replays.json"), "utf8"),
);
const manifest = { cases: await loadCases() };
const cases = values.case
  ? manifest.cases.filter((item) => item.id === values.case)
  : manifest.cases;
if (!cases.length) throw new Error(`Unknown benchmark case: ${values.case}`);

function run(executable, args, options = {}) {
  return new Promise((resolveRun) => {
    const child = spawn(executable, args, {
      ...options,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.once("close", (code, signal) => resolveRun({ code, signal, stdout, stderr }));
    child.once("error", (error) =>
      resolveRun({ code: null, signal: null, stdout, stderr: `${stderr}${error}` }),
    );
  });
}

const results = resolve(values["output-dir"]);
await mkdir(results, { recursive: true });
for (const item of cases) {
  const started = Date.now();
  const temporary = await mkdtemp(join(tmpdir(), `patchproof-benchmark-${item.id}-`));
  const repository = join(temporary, "repository");
  let result;
  try {
    const clone = await run(
      "git",
      ["clone", "--filter=blob:none", "--no-checkout", item.repository, repository],
      { cwd: temporary },
    );
    if (clone.code !== 0) throw new Error(clone.stderr || clone.stdout);
    const fetch = await run("git", ["fetch", "origin", item.base, item.head], {
      cwd: repository,
    });
    if (fetch.code !== 0) throw new Error(fetch.stderr || fetch.stdout);
    if (item.cohort === "community") {
      const parent = await run("git", ["show", "-s", "--format=%P", item.head], {
        cwd: repository,
      });
      if (parent.code !== 0 || parent.stdout.trim() !== item.base)
        throw Error("Expected a single-parent fix with the supplied base.");
    }
    const checkout = await run("git", ["checkout", "--detach", item.head], {
      cwd: repository,
    });
    if (checkout.code !== 0) throw new Error(checkout.stderr || checkout.stdout);

    const configPath = join(temporary, ".patchproof-benchmark.yml");
    await writeFile(
      configPath,
      stringify({
        version: 1,
        adapter: item.adapter,
        projectRoot: item.projectRoot,
        execution: executionFor(item),
        tests: {
          include: item.include,
          exclude: [],
          support: item.support ?? [],
          expectedFailures: replays[item.id] ?? {},
          expectedSuiteFailures: suiteReplays[item.id],
        },
        report: { format: "json", output: null },
      }),
      "utf8",
    );
    const args = [
      resolve(values.cli),
      values.mode,
      "--config",
      configPath,
      "--base",
      item.base,
      "--head",
      item.head,
      "--format",
      "json",
    ];
    if (values.mode === "check") args.push("--yes", "--quiet");
    const execution = await run(process.execPath, args, {
      cwd: repository,
      env: {
        ...process.env,
        CI: "true",
        ...(item.id === "jsonschema-8cff13d" ? { PYTHONHASHSEED: "0" } : {}),
      },
    });
    let parsed = null;
    try {
      const report = JSON.parse(execution.stdout);
      if (
        report.schemaVersion === 1 &&
        report.tool?.name === "patchproof" &&
        report.repository?.baseSha === item.base &&
        report.repository?.headSha === item.head &&
        Array.isArray(report.tests) &&
        (values.mode === "inspect"
          ? report.adapter === item.adapter && execution.code === 0
          : report.execution?.adapter === item.adapter && typeof report.aggregate === "string")
      )
        parsed = report;
    } catch {
      // The raw, bounded failure is retained below.
    }
    result = {
      schemaVersion: 1,
      id: item.id,
      repository: item.repository,
      base: item.base,
      head: item.head,
      title: item.title,
      mode: values.mode,
      expectedStatus: item.expectedStatus,
      matchesExpectation:
        parsed && values.mode === "check" ? parsed.aggregate === item.expectedStatus : null,
      actualStatus:
        values.mode === "inspect"
          ? parsed
            ? parsed.tests?.length
              ? "selected"
              : "no_tests"
            : null
          : (parsed?.aggregate ?? null),
      tool: parsed?.tool,
      selectedTests: parsed?.tests ?? [],
      suite: parsed?.suite ?? null,
      durationMs: Date.now() - started,
      exitCode: execution.code,
      supported: parsed !== null,
      stdout: parsed ? undefined : execution.stdout.slice(-8000),
      stderr: execution.stderr.slice(-8000),
      recordedAt: new Date().toISOString(),
    };
  } catch (error) {
    result = {
      schemaVersion: 1,
      id: item.id,
      repository: item.repository,
      base: item.base,
      head: item.head,
      title: item.title,
      mode: values.mode,
      expectedStatus: item.expectedStatus,
      actualStatus: null,
      selectedTests: [],
      suite: null,
      durationMs: Date.now() - started,
      exitCode: null,
      supported: false,
      stderr: String(error).slice(-8000),
      recordedAt: new Date().toISOString(),
    };
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
  const filename = `${item.id}.${values.mode}.json`;
  await writeFile(join(results, filename), `${JSON.stringify(result, null, 2)}\n`, "utf8");
  console.log(
    `${basename(filename)}: ${result.supported ? (result.actualStatus ?? "recorded") : "unsupported"}`,
  );
}
