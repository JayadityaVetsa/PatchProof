import assert from "node:assert/strict";
import test from "node:test";
import { validatePilotCommands } from "./pilot-commands.mjs";

const packageName = "@jayadityavetsa/patchproof";
const currentVersion = "0.1.7";

test("rejects stale pilot pins even when latest commands are present", () => {
  const markdown = `\`\`\`sh
npx ${packageName}@latest inspect --head HEAD
npx ${packageName}@latest check --head HEAD
npx ${packageName}@0.1.6 inspect --head HEAD
\`\`\`
`;

  assert.deepEqual(validatePilotCommands(markdown, packageName, currentVersion), [
    `docs/pilot/index.md: stale pilot \`inspect\` command pins \`${packageName}@0.1.6\`.`,
  ]);
});

test("reports a missing pilot command", () => {
  const markdown = `\`\`\`sh
npx ${packageName}@latest inspect --head HEAD
\`\`\`
`;

  assert.deepEqual(validatePilotCommands(markdown, packageName, currentVersion), [
    `docs/pilot/index.md: expected pilot \`check\` command \`npx ${packageName}@latest check --head HEAD\` (stale pin or missing command).`,
  ]);
});
