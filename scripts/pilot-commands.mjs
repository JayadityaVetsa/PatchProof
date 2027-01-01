function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function validatePilotCommands(markdown, packageName, currentVersion) {
  const failures = [];
  const shellLines = [...markdown.matchAll(/```(?:sh|bash|shell|console)?\n([\s\S]*?)```/g)]
    .flatMap((match) => match[1].split("\n"))
    .map((line) => line.trim());

  for (const subcommand of ["inspect", "check"]) {
    const expected = `npx ${packageName}@latest ${subcommand} --head HEAD`;
    if (!shellLines.includes(expected)) {
      failures.push(
        `docs/pilot/index.md: expected pilot \`${subcommand}\` command \`${expected}\` (stale pin or missing command).`,
      );
    }
  }

  const escapedPackage = escapeRegExp(packageName);
  const pinnedCommand = new RegExp(
    `\\bnpx\\s+(?:(?:-y|--yes|--[\\w-]+(?:=[^\\s]+)?)\\s+)*${escapedPackage}@([^\\s]+)\\s+(inspect|check)\\b`,
  );
  for (const line of shellLines) {
    const match = line.match(pinnedCommand);
    if (match && match[1] !== "latest" && match[1] !== currentVersion) {
      failures.push(
        `docs/pilot/index.md: stale pilot \`${match[2]}\` command pins \`${packageName}@${match[1]}\`.`,
      );
    }
  }

  return failures;
}
