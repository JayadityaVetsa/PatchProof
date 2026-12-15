import { homedir, tmpdir } from "node:os";
import type { InspectionResult, PatchProofReport } from "@patchproof/adapter-api";

const SECRET_NAME = /(token|secret|password|passwd|api[_-]?key|credential|authorization|cookie)/i;

export interface RedactionContext {
  readonly repositoryRoot: string;
  readonly worktreeRoot?: string;
}

function variants(value: string): string[] {
  if (!value) return [];
  return [
    ...new Set([
      value,
      value.replaceAll("\\", "/"),
      value.replaceAll("/", "\\"),
      value.replaceAll("/", "\\").replaceAll("\\", "\\\\"),
    ]),
  ];
}

export function secretEnvironmentValues(environment: NodeJS.ProcessEnv = process.env): string[] {
  return Object.entries(environment)
    .filter(([name, value]) => SECRET_NAME.test(name) && Boolean(value))
    .map(([, value]) => value!)
    .filter((value) => value.length >= 4);
}

export function redactText(value: string, context: RedactionContext): string {
  return makeRedactor(context)(value);
}

function makeRedactor(context: RedactionContext) {
  const replacements: ReadonlyArray<readonly [string, string]> = [
    ...variants(context.repositoryRoot).map((path) => [path, "<repository>"] as const),
    ...variants(context.worktreeRoot ?? "").map((path) => [path, "<worktrees>"] as const),
    ...variants(homedir()).map((path) => [path, "<home>"] as const),
    ...variants(tmpdir()).map((path) => [path, "<temp>"] as const),
    ...secretEnvironmentValues().map((secret) => [secret, "[REDACTED]"] as const),
  ];
  return (value: string) => {
    let result = value;
    for (const [sensitive, replacement] of replacements) {
      if (sensitive) result = result.split(sensitive).join(replacement);
    }
    result = result.replace(
      /((?:token|secret|password|passwd|api[_-]?key|credential|authorization|cookie)\s*[=:]\s*)([^\s,;]+)/gi,
      "$1[REDACTED]",
    );
    return result
      .split(/\r?\n/)
      .map((line) => (line.startsWith("::") ? `\u200b${line}` : line))
      .join("\n");
  };
}

// Redact every string, including selection metadata, nested previews and
// diagnostic details. Never serialize a runner's environment.
function sanitize<T extends PatchProofReport | InspectionResult>(
  value: T,
  context: RedactionContext,
): T {
  const redact = makeRedactor(context);
  return JSON.parse(
    JSON.stringify(value, (key, item) =>
      key === "env" ? undefined : typeof item === "string" ? redact(item) : item,
    ),
  );
}
export function sanitizeReport(
  report: PatchProofReport,
  context: RedactionContext,
): PatchProofReport {
  return sanitize(report, context);
}
export function sanitizeInspection(
  inspection: InspectionResult,
  context: RedactionContext,
): InspectionResult {
  return sanitize(inspection, context);
}
