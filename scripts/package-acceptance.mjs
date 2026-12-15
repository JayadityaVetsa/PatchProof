import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { runShim, runTool, withPackage, version, workspace as root } from "./package-tools.mjs";
const exec = promisify(execFile);
await withPackage("build", async (tarball, installRoot) => {
  const prefix = join(installRoot, "global prefix");
  const cache = join(installRoot, "npm cache");
  await runTool(
    "npm",
    [
      "install",
      "--global",
      "--offline",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--prefix",
      prefix,
      tarball,
    ],
    { cwd: installRoot, env: { ...process.env, npm_config_cache: cache }, windowsHide: true },
  );
  const executable =
    process.platform === "win32"
      ? join(prefix, "patchproof.cmd")
      : join(prefix, "bin", "patchproof");
  const { stdout: versionOutput } = await runShim(executable, ["--version"], {
    cwd: installRoot,
    windowsHide: true,
  });
  if (versionOutput.trim() !== version) {
    throw new Error(`Unexpected installed version: ${versionOutput}`);
  }
  await exec("node", [join(root, "scripts", "acceptance.mjs"), executable], {
    cwd: root,
    windowsHide: true,
  });
  await exec("node", [join(root, "scripts", "python-acceptance.mjs"), executable], {
    cwd: root,
    windowsHide: true,
  });
  console.log("Installed CLI, Python and Action acceptance passed for", version);
});
