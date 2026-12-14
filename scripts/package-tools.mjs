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
