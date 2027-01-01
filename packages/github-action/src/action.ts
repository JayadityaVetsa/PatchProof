import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { stripVTControlCharacters } from "node:util";
import * as core from "@actions/core";
import { context } from "@actions/github";
import { exitCodeFor, loadConfig, prepareRun, redactText, TOOL_VERSION } from "@patchproof/core";
import { findRepositoryRoot, mergeBaseForPair } from "@patchproof/git";
import { renderJson, renderMarkdown } from "@patchproof/reporters";

const testStatuses = ["proven", "not_proven", "still_failing", "inconclusive"] as const;
const policies = new Set([...testStatuses, "no_tests", "regression", "error", "non-proven"]);

function adapterInput(): "javascript" | "python" | undefined {
  const adapter = core.getInput("adapter") || undefined;
  if (adapter !== undefined && adapter !== "javascript" && adapter !== "python") {
    throw new Error("The adapter input must be javascript or python.");
  }
  return adapter;
}

function readInputs() {
  if (context.eventName === "pull_request_target") {
    throw new Error(
      "PatchProof cannot run on pull_request_target. Use pull_request with read-only permissions.",
    );
  }
  const adapter = adapterInput();
  const failOn = (core.getInput("fail-on") || "non-proven").split(",").map((value) => value.trim());
  if (failOn.some((value) => !policies.has(value))) {
    throw new Error(`Invalid fail-on input. Choose from ${[...policies].join(", ")}.`);
  }
  const upload = core.getBooleanInput("upload-report");
  const payload = context.payload.pull_request;
  const explicitBase = core.getInput("base");
  const base = explicitBase || payload?.base?.sha;
  // GITHUB_SHA is the synthetic merge commit on a PR. Do not substitute it for a missing head.
  const head =
    core.getInput("head") ||
    payload?.head?.sha ||
    (context.eventName === "pull_request" ? undefined : context.sha);
  if (!base || !head) {
    throw new Error("Base/head SHAs are unavailable. Use pull_request or provide explicit inputs.");
  }
  return {
    adapter,
    failOn,
    upload,
    base,
    head,
    selectors: core
      .getInput("tests")
      .split(/\r?\n/)
      .map((value) => value.trim())
      .filter(Boolean),
    configPath: core.getInput("config") || undefined,
    useMergeBase: context.eventName === "pull_request" && !explicitBase,
  } as const;
}

export async function runAction(): Promise<void> {
  let repositoryRoot = process.cwd();
  let reported = false;
  try {
    const inputs = readInputs();
    repositoryRoot = await findRepositoryRoot(process.cwd());
    const base = inputs.useMergeBase
      ? await mergeBaseForPair(repositoryRoot, inputs.base, inputs.head)
      : inputs.base;
    if (base !== inputs.base) {
      core.info(`Using common ancestor ${base} because the pull request base has advanced.`);
    }
    const { config } = await loadConfig(repositoryRoot, inputs.configPath, {
      base,
      head: inputs.head,
      adapter: inputs.adapter,
      approved: true,
      format: "json",
    });
    const prepared = await prepareRun({
      repositoryRoot,
      config,
      allowDirty: false,
      selectors: inputs.selectors,
      consent: "ci",
      onProgress: (message) =>
        core.info(
          stripVTControlCharacters(redactText(message, { repositoryRoot })).replace(
            /[\r\n]+/g,
            " ",
          ),
        ),
    });
    const report = await prepared.execute();
    // Leave the source tree clean and preserve existing files, including earlier reports.
    const directory = await mkdtemp(
      join(process.env.RUNNER_TEMP || tmpdir(), "patchproof-report-"),
    );
    const reportPath = join(directory, "patchproof-report.json");
    await writeFile(reportPath, renderJson(report), { encoding: "utf8", flag: "wx", mode: 0o600 });
    core.setOutput("version", TOOL_VERSION);
    core.setOutput("status", report.aggregate);
    reported = true;
    core.setOutput("report-path", reportPath);
    core.setOutput("selected-count", report.tests.length);
    for (const status of testStatuses) {
      core.setOutput(
        `${status.replace("_", "-")}-count`,
        report.tests.filter((test) => test.status === status).length,
      );
    }
    await core.summary.addRaw(renderMarkdown(report)).write();
    if (inputs.upload) {
      const { DefaultArtifactClient } = await import(
        /* webpackMode: "eager" */ "@actions/artifact"
      );
      await new DefaultArtifactClient().uploadArtifact(
        "patchproof-report",
        [reportPath],
        directory,
        { retentionDays: 14 },
      );
    }
    const shouldFail = inputs.failOn.includes("non-proven")
      ? exitCodeFor(report.aggregate) !== 0
      : inputs.failOn.includes(report.aggregate);
    if (shouldFail) core.setFailed(`PatchProof aggregate: ${report.aggregate}`);
  } catch (error) {
    if (!reported) core.setOutput("status", "error");
    const message = error instanceof Error ? error.message : String(error);
    core.setFailed(stripVTControlCharacters(redactText(message, { repositoryRoot })));
  }
}
