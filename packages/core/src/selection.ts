import type {
  AdapterContext,
  DiscoveredTest,
  PatchProofAdapter,
  RepositoryDiff,
  RepositorySnapshot,
} from "@patchproof/adapter-api";
import { matchSnapshotFiles } from "@patchproof/git";
import { planTargets } from "./outcome.js";

export async function selectTests(
  adapter: PatchProofAdapter,
  context: AdapterContext & { snapshot: RepositorySnapshot },
  diff: RepositoryDiff,
  selectors: readonly string[] = [],
): Promise<readonly DiscoveredTest[]> {
  if (!selectors.length) return planTargets(await adapter.discoverTests(context, diff), context);

  const requests = [...new Set(selectors)].map((selector) => {
    const separator = selector.indexOf("::");
    const file = separator < 0 ? selector : selector.slice(0, separator);
    const exact = separator >= 0;
    const paths = matchSnapshotFiles(context.snapshot, context.projectRoot, file, exact);
    return { selector, paths, exact };
  });
  const paths = new Set(requests.flatMap((request) => [...request.paths]));
  const changes = new Map(diff.entries.map((entry) => [entry.path, entry]));
  // Ask the adapter for every case in each selected head file, preserving
  // its normal include/exclude rules. Restore the actual diff metadata below.
  const candidates = await adapter.discoverTests(context, {
    ...diff,
    entries: [...paths].map((path) => ({
      path,
      status: "added",
      addedLines: [],
      changedRanges: changes.get(path)?.changedRanges ?? [],
    })),
  });
  const selected = new Set<DiscoveredTest>();
  for (const { selector, paths, exact } of requests) {
    const matches = candidates.filter(
      (test) => paths.has(test.file) && (!exact || test.id === selector),
    );
    if (!matches.length)
      throw new Error(
        `No eligible test matched --test "${selector}". Check the head revision, project-relative path, case ID and test filters.`,
      );
    if (
      exact &&
      (matches.length !== 1 || planTargets(matches, context)[0]?.granularity !== "case")
    ) {
      throw new Error(
        `Cannot target --test "${selector}" unambiguously. Select the whole test file instead.`,
      );
    }
    for (const test of matches) selected.add(test);
  }
  const targets = planTargets(
    candidates.filter((test) => selected.has(test)),
    context,
  );
  for (const request of requests) {
    if (request.exact && !targets.some((t) => t.id === request.selector)) {
      throw new Error(
        `A file-level fallback would widen --test "${request.selector}". Select the whole file instead.`,
      );
    }
  }
  return targets.map((test) => {
    const status = changes.get(test.file)?.status;
    return {
      ...test,
      changeKind: !status ? "unchanged" : status === "added" ? "added" : "modified",
      selectionReason: "Explicitly selected with --test.",
    };
  });
}
