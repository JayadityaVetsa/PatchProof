import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parse as parseYaml } from "yaml";
import { z } from "zod";

const root = resolve(import.meta.dirname, "..");
const docs = join(root, "docs");
const files = [];

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await walk(path);
    else if (entry.name.endsWith(".md")) files.push(path);
  }
}

await walk(docs);

const command = z.union([z.string().min(1), z.array(z.string()).min(1)]);
const config = z
  .object({
    version: z.literal(1),
    base: z.string().optional(),
    head: z.string().optional(),
    adapter: z.enum(["javascript", "python"]).optional(),
    projectRoot: z.string().optional(),
    execution: z
      .object({
        approved: z.boolean().optional(),
        setup: command.optional(),
        targetedTest: command.optional(),
        suite: command.optional(),
        timeoutSeconds: z.number().positive().optional(),
        suiteTimeoutSeconds: z.number().positive().optional(),
        keepWorktrees: z.boolean().optional(),
      })
      .strict()
      .optional(),
    tests: z
      .object({
        include: z.array(z.string()).optional(),
        exclude: z.array(z.string()).optional(),
        support: z.array(z.string()).optional(),
        expectedSuiteFailures: z
          .record(
            z.string(),
            z
              .object({
                type: z.literal("TypeError"),
                message: z.string(),
                source: z.string(),
                jsonschemaReplay: z
                  .object({
                    validator: z.string(),
                    keyword: z.string(),
                    instance: z.string(),
                    schema: z.string(),
                    validInstance: z.string(),
                    expectedMessage: z.string().optional(),
                  })
                  .strict(),
              })
              .strict(),
          )
          .optional(),
        expectedFailures: z
          .record(
            z.string(),
            z
              .object({
                type: z.string().min(1),
                message: z.string().min(1).optional(),
                source: z.string().optional(),
                jsonschemaReplay: z
                  .object({
                    validator: z.enum([
                      "Draft3Validator",
                      "Draft4Validator",
                      "Draft6Validator",
                      "Draft7Validator",
                      "Draft201909Validator",
                      "Draft202012Validator",
                    ]),
                    keyword: z.string(),
                    expectedMessage: z.string().optional(),
                    schema: z.string(),
                    instance: z.string(),
                    validInstance: z.string(),
                  })
                  .strict()
                  .optional(),
                contains: z.string().min(8).optional(),
              })
              .strict()
              .refine((rule) => rule.message !== undefined || rule.contains !== undefined),
          )
          .optional(),
      })
      .strict()
      .optional(),
    report: z
      .object({
        format: z.enum(["text", "markdown", "json"]).optional(),
        output: z.string().nullable().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

const failures = [];
for (const file of files) {
  const text = await readFile(file, "utf8");
  for (const match of text.matchAll(/```ya?ml\n([\s\S]*?)```/g)) {
    if (!/^\s*version:\s*1/m.test(match[1])) continue;
    try {
      config.parse(parseYaml(match[1]));
    } catch (error) {
      failures.push(`${file}: invalid PatchProof YAML: ${String(error)}`);
    }
  }
  for (const match of text.matchAll(/```json\n([\s\S]*?)```/g)) {
    try {
      JSON.parse(match[1]);
    } catch (error) {
      failures.push(`${file}: invalid JSON: ${String(error)}`);
    }
  }
}

const cliPkg = JSON.parse(await readFile(join(root, "packages", "cli", "package.json"), "utf8"));
const pilotPage = join(docs, "pilot", "index.md");
const pilotSpec = `${cliPkg.name}@latest`;
const pilotText = (await readFile(pilotPage, "utf8")).replace(/\r\n/g, "\n");
for (const subcommand of ["inspect", "check"]) {
  const expected = `npx ${pilotSpec} ${subcommand} --head HEAD`;
  const hasExpected = [...pilotText.matchAll(/```(?:sh|bash|shell|console)?\n([\s\S]*?)```/g)].some(
    (match) => match[1].split("\n").some((line) => line.trim() === expected),
  );
  if (!hasExpected) {
    failures.push(
      `docs/pilot/index.md: expected pilot \`${subcommand}\` command \`${expected}\` (stale pin or missing command).`,
    );
  }
}

const schema = JSON.parse(await readFile(join(docs, "public", "patchproof.schema.json"), "utf8"));
if (schema.properties?.version?.const !== 1) {
  failures.push("The public configuration schema does not describe version 1.");
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log(`Validated examples in ${files.length} documentation pages.`);
}
