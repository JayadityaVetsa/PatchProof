import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { availableParallelism, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual, parseArgs, promisify } from "node:util";

const root = resolve(import.meta.dirname, "..");
const { values } = parseArgs({
  options: {
    cli: { type: "string", default: join(root, "packages/cli/dist/cli.cjs") },
    output: { type: "string", default: join(root, "artifacts/local-benchmark.json") },
    runs: { type: "string", default: "3" },
    observe: { type: "boolean", default: false },
  },
});
const runs = Number(values.runs);
if (!Number.isSafeInteger(runs) || runs < 1) throw new Error("--runs must be a positive integer.");
const cli = resolve(values.cli);
const output = resolve(values.output);
const exec = promisify(execFile);
const vitest = join(root, "node_modules/vitest");
const version = JSON.parse(await readFile(join(vitest, "package.json"), "utf8")).version;
const digest = async (file) =>
  createHash("sha256")
    .update(await readFile(file))
    .digest("hex");

// A private bin shim lets the actual adapter choose npx, runner, flags and filters.
// Do not link an entire dependency tree into a disposable checkout.
const setup = String.raw`
import { mkdir, writeFile } from "node:fs/promises";
await mkdir("node_modules/.bin", { recursive: true });
const start = "#!/usr/bin/env node\nimport(" + JSON.stringify(process.argv[2]) + ");\n";
await writeFile("node_modules/.bin/vitest", start, { mode: 0o755 });
if (process.platform === "win32") {
  await writeFile("node_modules/.bin/vitest.cmd", '@node "%~dp0vitest" %*\r\n');
}
`;

const regression = 'test("refund", () => expect(price(-7)).toBe(0));';
const scenarios = [
  {
    id: "proof",
    code: regression,
    tests: { refund: "proven" },
    aggregate: "proven",
  },
  {
    id: "weak",
    code: 'test("regular", () => expect(price(7)).toBe(7));',
    tests: { regular: "not_proven" },
    aggregate: "not_proven",
  },
  {
    id: "mixed",
    code: [
      'test("refund", () => expect(price(7)).toBe(7));',
      'test("refund edge", () => expect(price(-7)).toBe(0));',
    ].join("\n"),
    tests: { refund: "not_proven", "refund edge": "proven" },
    aggregate: "not_proven",
  },
  {
    id: "nested-literal",
    code: 'describe("cart (USD)", () => test("refund [1] + tax?", () => expect(price(-7)).toBe(0)));',
    tests: { "cart (USD) > refund [1] + tax?": "proven" },
    aggregate: "proven",
  },
  {
    id: "unicode-neighbor",
    baseCode: [
      'describe("cafe\\u0301 (USD)", () => {',
      '  test("refund [1] + (tax)?", () => expect(price(-7)).toBe(0));',
      '  test("refund [1] + (tax)? [extra]", () => expect(price(7)).toBe(7));',
      "});",
    ].join("\n"),
    code: [
      'describe("cafe\\u0301 (USD)", () => {',
      '  test("refund [1] + (tax)?", () => expect(price(-7)).toBe(0));',
      '  test("refund [1] + (tax)? [extra]", () => expect(price(5)).toBe(5));',
      "});",
    ].join("\n"),
    tests: { "cafe\u0301 (USD) > refund [1] + (tax)? [extra]": "not_proven" },
    suite: "improved",
    aggregate: "not_proven",
  },
  {
    id: "runtime-error",
    code: `test("unusable", () => {
      if (price(-7) < 0) throw new TypeError("negative amount");
      expect(price(-7)).toBe(0);
    });`,
    tests: { unusable: "inconclusive" },
    aggregate: "inconclusive",
  },
  {
    id: "skipped-on-head",
    code: `test("skipped", (context) => {
      if (price(-7) === 0) context.skip();
      expect(price(-7)).toBe(0);
    });`,
    tests: { skipped: "inconclusive" },
    aggregate: "inconclusive",
  },
  {
    id: "still-failing",
    implementation: "Math.max(-1, cents)",
    code: regression,
    tests: { refund: "still_failing" },
    suite: "regression",
    aggregate: "regression",
  },
  {
    id: "suite-regression",
    implementation: "0",
    code: regression,
    tests: { refund: "proven" },
    suite: "regression",
    aggregate: "regression",
  },
  { id: "no-tests", tests: {}, aggregate: "no_tests" },
];

function median(samples) {
  const sorted = samples.toSorted((a, b) => a - b);
  const i = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2;
}

async function benchmark(scenario, scratch, env) {
  const cwd = join(scratch, scenario.id);
  await mkdir(cwd);
  const git = async (...args) =>
    (await exec("git", args, { cwd, env, windowsHide: true, timeout: 30_000 })).stdout.trim();
  const write = (name, contents) => writeFile(join(cwd, name), contents + "\n");
  async function commit(message, expression) {
    await write("price.js", `export const price = (cents) => ${expression};`);
    await git("add", ".");
    await git("commit", "-m", message);
    return git("rev-parse", "HEAD");
  }

  await git("init", "-b", "main");
  await git("config", "user.name", "PatchProof");
  await git("config", "user.email", "fixture@example.invalid");
  await write(
    "package.json",
    JSON.stringify({ type: "module", devDependencies: { vitest: version } }),
  );
  await write("vitest.config.mjs", "export default { test: { globals: true, maxWorkers: 1 } };");
  const header = 'import { price } from "./price.js";\n';
  await write("existing.test.js", header + 'test("existing", () => expect(price(3)).toBe(3));');
  if (scenario.baseCode) await write("changed.test.js", header + scenario.baseCode);
  const base = await commit("base", "cents");
  if (scenario.code) await write("changed.test.js", header + scenario.code);
  const head = await commit("head", scenario.implementation ?? "Math.max(0, cents)");
  const before = await git("worktree", "list", "--porcelain");
  const expected = {
    aggregate: scenario.aggregate,
    suite: scenario.suite ?? "healthy",
    exit: { proven: 0, inconclusive: 3 }[scenario.aggregate] ?? 1,
    tests: scenario.tests,
  };
  const samples = [];
  for (let i = 0; i < runs; i++) {
    const args = [
      cli,
      "check",
      "--config",
      join(scratch, "fixture.yml"),
      "--base",
      base,
      "--head",
      head,
      "--yes",
      "--quiet",
      "--format",
      "json",
    ];
    const started = performance.now();
    const result = await exec(process.execPath, args, {
      cwd,
      env,
      windowsHide: true,
      maxBuffer: 8 * 1024 * 1024,
      timeout: 600_000,
    }).catch((error) => {
      if (typeof error.code !== "number" || !error.stdout) throw error;
      return error;
    });
    const wallMs = Math.round(performance.now() - started);
    const report = JSON.parse(result.stdout);
    if (
      report.repository?.baseSha !== base ||
      report.repository?.headSha !== head ||
      report.execution?.adapter !== "javascript" ||
      !Array.isArray(report.tests)
    )
      throw new Error(`${scenario.id}: unexpected CLI report or revisions.`);
    if (
      (await git("worktree", "list", "--porcelain")) !== before ||
      (await git("status", "--porcelain")) !== "" ||
      (await readdir(env.TMPDIR)).some((name) => name.startsWith("patchproof-"))
    )
      throw new Error(`${scenario.id}: fixture modified or worktree cleanup incomplete.`);
    const actual = {
      aggregate: report.aggregate,
      suite: report.suite.status,
      exit: result.code ?? 0,
      tests: Object.fromEntries(report.tests.map((t) => [t.displayName, t.status])),
    };
    const matched =
      isDeepStrictEqual(actual, expected) &&
      report.tests.length === Object.keys(expected.tests).length &&
      report.tests.every(
        (t) => t.granularity === "case" && t.id === `changed.test.js::${t.displayName}`,
      );
    samples.push({ wallMs, matched, actual });
    if (!matched) console.error(scenario.id, { expected, actual });
  }
  const medianMs = median(samples.map((s) => s.wallMs));
  const matches = samples.filter((s) => s.matched).length;
  console.log(`${scenario.id}: ${matches}/${runs} matched, median ${medianMs} ms`);
  return { id: scenario.id, base, head, expected, medianMs, samples };
}

const result = {
  schemaVersion: 1,
  recordedAt: new Date().toISOString(),
  environment: {
    platform: process.platform,
    architecture: process.arch,
    parallelism: availableParallelism(),
    node: process.version,
    git: (await exec("git", ["--version"], { windowsHide: true })).stdout.trim(),
    vitest: version,
  },
  cliSha256: await digest(cli),
  harnessSha256: await digest(import.meta.filename),
  runs,
  observe: values.observe,
  scenarios: [],
};
// Vite cannot resolve test modules when the project root contains a URL fragment.
const parent = tmpdir().includes("#") ? join(root, "artifacts") : tmpdir();
if (parent.includes("#")) throw new Error("Run with a temporary directory without '#'.");
await mkdir(parent, { recursive: true });
const scratch = await mkdtemp(join(parent, "pp-bench-"));
try {
  const temporary = join(scratch, "tmp");
  await mkdir(temporary);
  const env = {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([key]) => !/^(GIT_|PATCHPROOF_|NPM_CONFIG_)/i.test(key)),
    ),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: join(scratch, "empty.gitconfig"),
    GIT_AUTHOR_DATE: "2025-01-01T00:00:00Z",
    GIT_COMMITTER_DATE: "2025-01-01T00:00:00Z",
    TMPDIR: temporary,
    TEMP: temporary,
    TMP: temporary,
    npm_config_offline: "true",
    npm_config_update_notifier: "false",
    npm_config_cache: join(scratch, "npm-cache"),
    CI: "true",
  };
  await writeFile(join(scratch, "setup.mjs"), setup);
  await writeFile(
    join(scratch, "fixture.yml"),
    JSON.stringify({
      version: 1,
      execution: {
        setup: [
          process.execPath,
          join(scratch, "setup.mjs"),
          pathToFileURL(join(vitest, "vitest.mjs")).href,
        ],
        timeoutSeconds: 90,
        suiteTimeoutSeconds: 90,
      },
    }),
  );
  for (const scenario of scenarios) result.scenarios.push(await benchmark(scenario, scratch, env));
} finally {
  await rm(scratch, { recursive: true, force: true, maxRetries: 3 });
}

const samples = result.scenarios.flatMap((s) => s.samples);
const matched = samples.filter((s) => s.matched).length;
result.summary = {
  matched,
  total: samples.length,
  falseProofs: result.scenarios.reduce(
    (sum, scenario) =>
      sum +
      scenario.samples.reduce(
        (n, sample) =>
          n +
          Object.entries(sample.actual.tests).filter(
            ([name, status]) => status === "proven" && scenario.expected.tests[name] !== "proven",
          ).length,
        0,
      ),
    0,
  ),
  medianWallMs: median(samples.map((s) => s.wallMs)),
};
await mkdir(dirname(output), { recursive: true });
await writeFile(output, JSON.stringify(result, null, 2) + "\n");
console.log(
  `${matched}/${samples.length} matched; ${result.summary.falseProofs} false proofs. Wrote ${output}`,
);
if (!values.observe && matched !== samples.length) process.exitCode = 1;
