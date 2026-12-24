import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { format } from "prettier";
const root = join(import.meta.dirname, "..", "benchmarks");
const sha = z.string().regex(/^[0-9a-f]{40}$/);
const schema = z
  .object({
    id: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(64),
    repo: z.string().regex(/^[a-zA-Z0-9][\w-]*\/[a-zA-Z0-9][\w.-]*$/),
    base: sha,
    head: sha,
    title: z.string().trim().min(8).max(180),
    adapter: z.enum(["python", "javascript"]),
    support: z
      .array(z.string().regex(/^tests\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:pdf|csv|json|txt)$/))
      .max(12)
      .optional(),
    python: z.enum(["3.10", "3.11", "3.12", "3.13", "3.14", "3.15"]).optional(),
    pytest: z
      .string()
      .regex(/^\d+\.\d+\.\d+$/)
      .optional(),
    dependencies: z
      .array(z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*(?:==[0-9]+(?:\.[0-9]+)*)?$/))
      .max(24)
      .optional(),
  })
  .strict();
export function expand(input) {
  const c = schema.parse(input);
  if (c.base === c.head) throw Error("Base and head must differ.");
  const python = c.adapter === "python";
  if (!python && (c.dependencies || c.python || c.pytest))
    throw Error("Runtime settings are for Python only.");
  return {
    ...c,
    repository: "https://github.com/" + c.repo + ".git",
    projectRoot: ".",
    cohort: "community",
    include: python ? ["**/test_*.py", "**/*_test.py"] : ["**/*.test.*", "**/*.spec.*"],
    setup:
      c.dependencies || c.pytest
        ? [
            "python",
            "-m",
            "pip",
            "install",
            "-e",
            ".",
            "pytest==" + (c.pytest ?? "8.4.2"),
            ...(c.dependencies ?? []),
          ]
        : undefined,
    expectedStatus: "proven",
    timeoutSeconds: 180,
  };
}
export async function cases() {
  const { cases: items } = JSON.parse(await readFile(join(root, "manifest.json"), "utf8"));
  const directory = join(root, "community");
  for (const name of (await readdir(directory)).sort()) {
    if (!name.endsWith(".json")) continue;
    const item = expand(JSON.parse(await readFile(join(directory, name), "utf8")));
    if (name !== item.id + ".json") throw Error("Case filename must match id: " + name);
    if (items.some((c) => c.id === item.id || c.head === item.head))
      throw Error("Duplicate case: " + name);
    items.push(item);
  }
  return items;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, id, repo, base, head, adapter, ...words] = process.argv.slice(2);
  const items = await cases();
  if (command === "add") {
    const input = { id, repo, base, head, adapter, title: words.join(" ") };
    const item = expand(input);
    if (items.some((c) => c.id === id || c.head === head)) throw Error("Duplicate id or fix.");
    await writeFile(
      join(root, "community", item.id + ".json"),
      await format(JSON.stringify(input), { parser: "json" }),
      { flag: "wx" },
    );
    console.log("Next: node scripts/run-benchmark.mjs --case " + item.id + " --mode inspect");
  } else if (command === "matrix") {
    const cohort = process.env.COHORT;
    const requested =
      process.env.SELECTED?.split(",")
        .map((id) => id.trim())
        .filter(Boolean) ?? [];
    const ids = items
      .filter((c) => cohort === "all" || (c.cohort ?? "original") === cohort)
      .map((c) => c.id)
      .filter((id) => !requested.length || requested.includes(id));
    if (
      !ids.length ||
      (requested.length && requested.length !== ids.length) ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !/^[a-z0-9-]+$/.test(id))
    )
      throw Error("Invalid matrix.");
    console.log(
      "ids=" +
        JSON.stringify(
          ids.map((id) => ({ id, python: items.find((c) => c.id === id).python ?? "3.12" })),
        ),
    );
  } else if (command === "validate") console.log("Validated " + items.length + " benchmark cases.");
  else throw Error("Use validate, matrix or add ID OWNER/REPO BASE HEAD python|javascript TITLE");
}
