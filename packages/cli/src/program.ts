import { join } from "node:path";
import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import process from "node:process";
import { createInterface } from "node:readline/promises";
import { stripVTControlCharacters } from "node:util";
import { Command, CommanderError, InvalidArgumentError, Option } from "commander";
import {
  exitCodeFor,
  inspectRun,
  loadConfig,
  prepareRun,
  redactText,
  TOOL_VERSION,
  type ConfigOverrides,
  type ExecutionPreview,
} from "@patchproof/core";
import { findRepositoryRoot } from "@patchproof/git";
import {
  parseReport,
  renderDemo,
  renderHtml,
  renderInspection,
  renderReport,
} from "@patchproof/reporters";

interface CompareOptions {
  base?: string;
  head?: string;
  config?: string;
  adapter?: ConfigOverrides["adapter"];
  projectRoot?: string;
  format?: ConfigOverrides["format"];
  output?: string;
  allowDirty?: boolean;
  test?: string[];
}

interface CheckOptions extends CompareOptions {
  testCommand?: string;
  suiteCommand?: string;
  setupCommand?: string;
  timeout?: number;
  yes?: boolean;
  keepWorktrees?: boolean;
  quiet?: boolean;
  debug?: boolean;
}

function duration(value: string): number {
  const match = /^(\d+)(ms|s|m)?$/.exec(value);
  if (!match) throw new InvalidArgumentError("Use a duration such as 120s or 2m.");
  const amount = Number(match[1]);
  const unit = match[2] ?? "s";
  const seconds = unit === "m" ? amount * 60 : unit === "ms" ? Math.ceil(amount / 1000) : amount;
  if (seconds <= 0 || seconds > 86_400) throw new InvalidArgumentError("Duration is out of range.");
  return seconds;
}

function comparison(command: Command): Command {
  return command
    .option(
      "--test <selector>",
      "select a project-relative file, glob or file::case instead of changed tests (repeatable)",
      (value: string, previous: string[] = []) => [...previous, value],
    )
    .option("--base <ref>", "base Git revision")
    .option("--head <ref>", "head Git revision")
    .option("--config <path>", "configuration file")
    .addOption(new Option("--adapter <name>", "test adapter").choices(["javascript", "python"]))
    .option("--project-root <path>", "project root inside the repository")
    .addOption(
      new Option("--format <format>", "output format").choices(["text", "markdown", "json"]),
    )
    .option("--output <path>", "write result to a file")
    .option("--allow-dirty", "compare committed revisions despite active changes");
}

function revisions(raw: CompareOptions): ConfigOverrides {
  return { base: raw.base, head: raw.head, adapter: raw.adapter, projectRoot: raw.projectRoot };
}

function errorMessage(error: unknown, repositoryRoot = process.cwd()): string {
  const message = error instanceof Error ? error.message : String(error);
  return stripVTControlCharacters(redactText(message, { repositoryRoot }));
}

async function confirmExecution(
  preview: ExecutionPreview,
  abort: AbortController,
): Promise<boolean> {
  process.stderr.write(
    [
      "PatchProof will execute repository commands with your user permissions.",
      `Repository: ${preview.repositoryRoot}`,
      `Base: ${preview.baseSha}`,
      `Head: ${preview.headSha}`,
      `Adapter: ${preview.adapter}`,
      `Project: ${preview.projectRoot}`,
      "Commands:",
      ...preview.commands.map((command) => `  - ${stripVTControlCharacters(command)}`),
      "",
    ].join("\n"),
  );
  if (!process.stdin.isTTY) {
    process.stderr.write("Use --yes only if you trust this repository and its commands.\n");
    return false;
  }
  const readline = createInterface({ input: process.stdin, output: process.stderr });
  readline.once("SIGINT", () => abort.abort());
  try {
    const answer = await readline.question("Continue? [y/N] ", { signal: abort.signal });
    return /^(y|yes)$/i.test(answer.trim());
  } finally {
    readline.close();
  }
}

async function check(raw: CheckOptions): Promise<number> {
  const abort = new AbortController();
  let executionStarted = false;
  let repositoryRoot = process.cwd();
  const onInterrupt = () => abort.abort();
  process.once("SIGINT", onInterrupt);
  process.once("SIGTERM", onInterrupt);
  try {
    repositoryRoot = await findRepositoryRoot(process.cwd());
    const { config } = await loadConfig(repositoryRoot, raw.config, {
      ...revisions(raw),
      setup: raw.setupCommand,
      targetedTest: raw.testCommand,
      suite: raw.suiteCommand,
      timeoutSeconds: raw.timeout,
      format: raw.format,
      output: raw.output,
      approved: raw.yes,
      keepWorktrees: raw.keepWorktrees,
    });
    const ci = process.env.CI === "true" || process.env.GITHUB_ACTIONS === "true";
    const consent = ci
      ? "ci"
      : raw.yes
        ? "flag"
        : config.execution.approved
          ? "configuration"
          : "interactive";
    abort.signal.throwIfAborted();
    const prepared = await prepareRun({
      repositoryRoot,
      config,
      allowDirty: Boolean(raw.allowDirty),
      selectors: raw.test,
      consent,
      signal: abort.signal,
      onProgress: raw.quiet
        ? undefined
        : (message) => {
            // Retained worktrees are a local debugging aid. Keep their paths usable.
            const safe = message.startsWith("Retained worktrees at ")
              ? message
              : redactText(message, { repositoryRoot });
            process.stderr.write(`${stripVTControlCharacters(safe).replace(/[\r\n]+/g, " ")}\n`);
          },
    });
    abort.signal.throwIfAborted();
    if (consent === "interactive" && !(await confirmExecution(prepared.preview, abort))) {
      process.stderr.write("Execution declined. No repository commands were run.\n");
      return 4;
    }
    abort.signal.throwIfAborted();
    executionStarted = true;
    const report = await prepared.execute();
    abort.signal.throwIfAborted();
    const output = renderReport(report, config.report.format, Boolean(raw.debug));
    if (config.report.output) await writeFile(config.report.output, output, "utf8");
    else process.stdout.write(output);
    return exitCodeFor(report.aggregate);
  } catch (error) {
    if (abort.signal.aborted) {
      process.stderr.write("PatchProof was interrupted.\n");
      return 4;
    }
    process.stderr.write(`PatchProof error: ${errorMessage(error, repositoryRoot)}\n`);
    return executionStarted ? 3 : 2;
  } finally {
    process.removeListener("SIGINT", onInterrupt);
    process.removeListener("SIGTERM", onInterrupt);
  }
}

async function writeHtml(output: string, html: string): Promise<void> {
  if (output === "-") {
    process.stdout.write(html);
    return;
  }
  try {
    // Exclusive create also protects the input if both arguments name the same file.
    await writeFile(output, html, { encoding: "utf8", flag: "wx", mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new Error("Output already exists. Choose a new path with --output.");
    }
    throw error;
  }
  process.stderr.write(`Wrote ${output}. Open this file in a browser.\n`);
}

const INIT_WORKFLOW = `name: PatchProof
on: pull_request
permissions:
  contents: read

jobs:
  patchproof:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: JayadityaVetsa/PatchProof@e024f985f8c184624bd3b2ec9ebcf3ed7536c4fd # 0.1.7
        with:
          fail-on: regression,still_failing
`;

export async function runCli(args: readonly string[]): Promise<number> {
  let exitCode = 0;
  const program = new Command()
    .name("patchproof")
    .exitOverride()
    .description("Prove that changed regression tests distinguish head from base.")
    .version(TOOL_VERSION)
    .addHelpText("after", "\nTry it without a repository: patchproof demo --output demo.html");

  program
    .command("init")
    .description("Create a pinned GitHub Actions workflow for pull requests.")
    .option("--dry-run", "print the proposed workflow YAML without creating files")
    .action(async ({ dryRun }: { dryRun?: boolean }) => {
      let directory = await findRepositoryRoot(process.cwd());
      if (dryRun) {
        process.stdout.write(INIT_WORKFLOW);
        return;
      }
      for (const name of [".github", "workflows"]) {
        directory = join(directory, name);
        try {
          await mkdir(directory);
        } catch (error) {
          if (
            (error as NodeJS.ErrnoException).code !== "EEXIST" ||
            !(await lstat(directory)).isDirectory()
          )
            throw error;
        }
      }
      const path = join(directory, "patchproof.yml");
      try {
        await writeFile(path, INIT_WORKFLOW, { flag: "wx" });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        throw new Error(".github/workflows/patchproof.yml already exists. No changes made.");
      }
      process.stdout.write(
        "Created .github/workflows/patchproof.yml. Review and commit it to check pull requests. Use disposable runners without secrets.\n",
      );
    });

  comparison(program.command("inspect"))
    .description("Show selected tests without executing repository code.")
    .action(async (raw: CompareOptions) => {
      const repositoryRoot = await findRepositoryRoot(process.cwd());
      const { config } = await loadConfig(repositoryRoot, raw.config, revisions(raw));
      const inspection = await inspectRun({
        repositoryRoot,
        config,
        allowDirty: Boolean(raw.allowDirty),
        selectors: raw.test,
      });
      const output = renderInspection(inspection, raw.format ?? "text");
      if (raw.output) await writeFile(raw.output, output, "utf8");
      else process.stdout.write(output);
    });

  comparison(program.command("check"))
    .description("Evaluate selected tests against base and head revisions.")
    .option("--test-command <command>", "trusted targeted test shell command")
    .option("--suite-command <command>", "trusted suite shell command")
    .option("--setup-command <command>", "trusted setup shell command")
    .option("--timeout <duration>", "per-test timeout", duration)
    .option("--yes", "approve host execution")
    .option("--keep-worktrees", "retain temporary worktrees")
    .option("--no-color", "disable color")
    .option("--quiet", "suppress progress")
    .option("--debug", "include detailed evidence")
    .action(async (raw: CheckOptions) => {
      exitCode = await check(raw);
    });

  program
    .command("demo")
    .description("Explore sample results offline without a repository or test run.")
    .requiredOption("--output <path>", "create a new HTML file, or use - for stdout")
    .action(async ({ output }: { output: string }) => {
      await writeHtml(output, renderDemo());
    });

  program
    .command("report <path>")
    .description("Turn a saved check JSON report into a standalone interactive HTML file.")
    .requiredOption("--output <path>", "create a new HTML file, or use - for stdout")
    .action(async (path: string, { output }: { output: string }) => {
      const report = parseReport(await readFile(path, "utf8"));
      await writeHtml(output, renderHtml(report));
    });

  try {
    await program.parseAsync(args.length ? args : ["--help"], { from: "user" });
    return exitCode;
  } catch (error) {
    // Commander already printed help, version, or the usage diagnostic.
    if (error instanceof CommanderError) return error.exitCode === 0 ? 0 : 2;
    process.stderr.write(`PatchProof error: ${errorMessage(error)}\n`);
    return 2;
  }
}
