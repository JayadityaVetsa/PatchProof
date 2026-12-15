import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { promisify } from "node:util";
import { withPackage, version, workspace as root } from "./package-tools.mjs";
const exec = promisify(execFile);
const artifacts = join(root, "artifacts");
await withPackage("check", async (tarball) => {
  const { stdout: listing } = await exec("tar", ["-tf", tarball], {
    cwd: root,
    encoding: "utf8",
  });
  const files = listing.trim().split(/\r?\n/);
  const allowed = new Set([
    "package/dist/cli.cjs",
    "package/LICENSE",
    "package/package.json",
    "package/README.md",
  ]);
  for (const file of files) {
    if (!allowed.has(file)) throw new Error(`Unexpected tarball file: ${file}`);
  }
  if (allowed.size !== new Set(files).size || allowed.size !== files.length)
    throw new Error("Missing or duplicated CLI package files.");
  const { stdout: packageJsonText } = await exec("tar", ["-xOf", tarball, "package/package.json"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 5 * 1024 * 1024,
  });
  const metadata = JSON.parse(packageJsonText);
  if (metadata.name !== "@jayadityavetsa/patchproof" || metadata.version !== version) {
    throw new Error("Tarball package identity does not match the alpha release.");
  }
  for (const file of files) {
    const { stdout } = await exec("tar", ["-xOf", tarball, file], {
      cwd: root,
      encoding: "buffer",
      maxBuffer: 10 * 1024 * 1024,
    });
    const text = stdout.toString("utf8");
    for (const forbidden of [root, homedir(), "npm_", "gho_", "github_pat_"]) {
      if (forbidden && text.includes(forbidden)) {
        throw new Error(`Sensitive/local value found in ${file}: ${forbidden}`);
      }
    }
  }
  const bytes = await readFile(tarball);
  const tarballName = basename(tarball);
  await mkdir(artifacts, { recursive: true });
  await writeFile(join(artifacts, tarballName), bytes);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  await writeFile(join(artifacts, "SHA256SUMS"), `${sha256}  ${basename(tarball)}\n`, "utf8");
  const sbom = {
    bomFormat: "CycloneDX",
    specVersion: "1.6",
    serialNumber: `urn:uuid:${sha256.slice(0, 8)}-${sha256.slice(8, 12)}-4${sha256.slice(13, 16)}-a${sha256.slice(17, 20)}-${sha256.slice(20, 32)}`,
    version: 1,
    metadata: {
      component: {
        type: "application",
        "bom-ref": `pkg:npm/%40jayadityavetsa/patchproof@${metadata.version}`,
        group: "@jayadityavetsa",
        name: "patchproof",
        version: metadata.version,
        licenses: [{ license: { id: "Apache-2.0" } }],
        purl: `pkg:npm/%40jayadityavetsa/patchproof@${metadata.version}`,
        hashes: [{ alg: "SHA-256", content: sha256 }],
      },
    },
    components: [],
    dependencies: [
      {
        ref: `pkg:npm/%40jayadityavetsa/patchproof@${metadata.version}`,
        dependsOn: [],
      },
    ],
  };
  await writeFile(
    join(artifacts, "patchproof-sbom.cdx.json"),
    `${JSON.stringify(sbom, null, 2)}\n`,
    "utf8",
  );
  console.log(`Release verification passed for ${tarballName}`);
});
