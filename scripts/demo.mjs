import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { renderDemo } from "../packages/reporters/dist/index.js";

const dir = process.argv.includes("--docs") ? "docs/public" : "artifacts";
await mkdir(dir, { recursive: true });
const path = join(dir, "patchproof-demo.html");
await writeFile(path, renderDemo());
console.log("Open " + path + " in your browser.");
