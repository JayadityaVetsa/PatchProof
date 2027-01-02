import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);
export const workspace = resolve(import.meta.dirname, "..");
export const { version } = JSON.parse(await readFile(join(workspace, "version.json"), "utf8"));

export async function temporaryDirectory(prefix, run) {
  const root = await mkdtemp(join(tmpdir(), prefix));
  try {
    return await run(root);
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 3 });
  }
}

// Use the same argument-preserving launcher for package manager and CLI shims.
export function runShim(file, args, options) {
  return process.platform === "win32"
    ? exec(
        "powershell.exe",
        [
          "-NoLogo",
          "-NoProfile",
          "-NonInteractive",
          "-File",
          join(workspace, "scripts", "run-command.ps1"),
          file,
          ...args,
        ],
        options,
      )
    : exec(file, args, options);
}
export function runTool(name, args, options) {
  return runShim(process.platform === "win32" ? name + ".cmd" : name, args, options);
}

export async function withPackage(task, run) {
  const options = { cwd: workspace, windowsHide: true };
  await runTool("corepack", ["pnpm", task], options);
  return temporaryDirectory("PatchProof acceptance with spaces ", async (directory) => {
    await runTool(
      "corepack",
      ["pnpm", "--filter", "@jayadityavetsa/patchproof", "pack", "--pack-destination", directory],
      options,
    );
    return run(join(directory, "jayadityavetsa-patchproof-" + version + ".tgz"), directory);
  });
}

/** Keep long minified lines and total output bounded while preserving context lines. */
export function boundOutput(text, { maxLineLength = 240, maxTotalLength = 8192 } = {}) {
  if (!text) return "";
  const lines = String(text).split(/\r?\n/);
  const boundedLines = lines.map((line) => {
    if (line.length <= maxLineLength) return line;
    const head = Math.min(120, Math.floor(maxLineLength / 2));
    const tail = Math.min(40, Math.floor(maxLineLength / 4));
    const omitted = line.length - head - tail;
    return `${line.slice(0, head)} ... [truncated ${omitted} chars] ... ${line.slice(-tail)}`;
  });
  const joined = boundedLines.join("\n").trim();
  if (joined.length <= maxTotalLength) return joined;
  let headSize = Math.floor(maxTotalLength / 4);
  let tailSize = Math.floor(maxTotalLength / 2);
  while (true) {
    const omitted = joined.length - headSize - tailSize;
    const marker = `\n... [truncated ${omitted} chars] ...\n`;
    if (marker.length >= maxTotalLength) return marker.slice(0, maxTotalLength);
    const contentLength = maxTotalLength - marker.length;
    const nextHeadSize = Math.floor(contentLength / 4);
    const nextTailSize = contentLength - nextHeadSize;
    if (nextHeadSize === headSize && nextTailSize === tailSize) {
      return `${joined.slice(0, headSize)}${marker}${joined.slice(-tailSize)}`;
    }
    headSize = nextHeadSize;
    tailSize = nextTailSize;
  }
}

/** Execute a Node script and throw a bounded error when it fails during startup or execution. */
export async function runBundledNodeScript(scriptPath, options = {}) {
  try {
    return await exec(process.execPath, [scriptPath], {
      ...options,
      maxBuffer: options.maxBuffer ?? 10 * 1024 * 1024,
    });
  } catch (error) {
    const stderr = boundOutput(error?.stderr);
    const stdout = boundOutput(error?.stdout);
    const details = [stderr, stdout].filter(Boolean).join("\n");
    const status = error?.code !== undefined ? ` (exit ${error.code})` : "";
    throw new Error(
      details
        ? `Bundled Action script failed${status}:\n${details}`
        : `Bundled Action script failed${status}: ${boundOutput(error?.message || String(error))}`,
    );
  }
}
