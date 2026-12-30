import { runInNewContext } from "node:vm";
import { controls } from "../src/viewer.js";
import { expect, it } from "vitest";
import { sampleReport } from "../src/sample.js";
import {
  parseReport,
  renderReport,
  renderHtml,
  renderDemo,
  renderInspection,
} from "../src/index.js";

it("round trips the v1 report and rejects invalid input", () => {
  const r = sampleReport();
  expect(parseReport(renderReport(r, "json"))).toEqual(r);
  for (const value of [
    "{",
    "{}",
    JSON.stringify({ ...r, schemaVersion: 2 }),
    JSON.stringify({ ...r, tests: [{}] }),
  ])
    expect(() => parseReport(value)).toThrow();
  expect(renderReport(r, "text", true)).toContain("2 proven");
  expect(renderReport(r, "markdown")).toContain("PP_HEAD_SUITE_REGRESSION");
});
it("keeps data inert across HTML and Markdown contexts", () => {
  const r = sampleReport();
  const marker = "</script><img src=x> | test\nmore";
  const edited = {
    ...r,
    tests: [{ ...r.tests[0]!, id: marker, displayName: marker, file: marker }],
  };
  const html = renderHtml(edited);
  expect(html).not.toContain(marker);
  expect(html).toContain("&lt;img");
  expect(html.split("<script>")).toHaveLength(2);
  expect(html).not.toContain("Sample data");
  expect(renderDemo()).toContain("Sample data");
  expect(renderReport(edited, "markdown")).toContain("&#124;");
});
it("shows both command plans and support files", () => {
  const r = sampleReport();
  const inspection = {
    ...r,
    tests: [],
    adapter: r.execution.adapter,
    supportFiles: ["tests/helper.ts"],
    commands: {
      setup: "head-install",
      targeted: [],
      suite: "head-run",
      base: { setup: "base-install", suite: "base-run", targeted: [] },
    },
  };
  for (const format of ["text", "json", "markdown"] as const) {
    const result = renderInspection(inspection, format);
    for (const term of ["tests/helper.ts", "head-install", "base-run"])
      expect(result).toContain(term);
  }
});

it("tracks print membership separately from the selected detail panel", () => {
  const rows = ["alpha", "beta", "gamma"].map((textContent, i) => ({
    textContent,
    dataset: { status: i < 2 ? "proven" : "not_proven" },
    setAttribute() {},
  }));
  const panels = rows.map(() => ({ hidden: false, dataset: { matches: "" } }));
  const filter = { dataset: { filter: "proven" }, setAttribute() {}, onclick() {} };
  const input = { value: "", oninput() {} };
  const reset = { onclick() {} };
  const matches = { textContent: "" };
  const empty = { hidden: true };
  const lists = { ".row": rows, article: panels, "[data-filter]": [filter] };
  const elements = { input, "#reset": reset, "#matches": matches, "#empty": empty, "#print": {} };
  runInNewContext(controls, {
    document: {
      querySelectorAll: (key: keyof typeof lists) => lists[key],
      querySelector: (key: keyof typeof elements) => elements[key],
    },
  });
  const included = () => panels.map((p) => p.dataset.matches);
  filter.onclick();
  expect(included()).toEqual(["true", "true", "false"]);
  expect(panels.map((p) => p.hidden)).toEqual([false, true, true]);
  expect(matches.textContent).toBe("2 of 3 targets");
  input.value = "gamma";
  input.oninput();
  expect(included()).toEqual(["false", "false", "false"]);
  expect(empty.hidden).toBe(false);
  reset.onclick();
  expect(included()).toEqual(["true", "true", "true"]);
});

it("prints escaped test IDs and wraps long evidence without a scroll box", () => {
  const r = sampleReport();
  const id = "case<1>&" + "long".repeat(80);
  const html = renderHtml({ ...r, tests: [{ ...r.tests[0]!, id }] });
  expect(html).toContain('class="print-id">ID · case&lt;1&gt;&amp;' + "long".repeat(80));
  const print = html.split("@media print")[1]!.split("</style>")[0]!;
  expect(print).toContain("article[hidden]:not([data-matches=false])");
  expect(print).toMatch(
    /pre\s*\{[^}]*max-height:none[^}]*overflow:visible[^}]*overflow-wrap:anywhere/,
  );
});

it("summarizes case vs file fallback counts at the top of markdown reports", () => {
  const base = sampleReport();
  const caseTest = base.tests[0]!;
  const makeFileTest = (id: string, fallbackReason?: string) => ({
    ...caseTest,
    id,
    displayName: id,
    file: id,
    granularity: "file" as const,
    selection: {
      changedRanges: [{ startLine: 1, endLine: 2 }],
      reason: "Changed file contains tests.",
      ...(fallbackReason !== undefined ? { fallbackReason } : {}),
    },
  });

  // All-case report
  const allCaseMd = renderReport(base, "markdown");
  expect(allCaseMd).toContain("- Targets: 5 selected (5 case-level, 0 file-level)");
  expect(allCaseMd).not.toContain("- File-level fallbacks:");
  expect(allCaseMd.indexOf("- Targets:")).toBeLessThan(allCaseMd.indexOf("| Status | Test |"));

  // Mixed report (1 case + 3 file-level across 2 reasons)
  const mixed = {
    ...base,
    tests: [
      caseTest,
      makeFileTest("tests/a.test.ts", "Parameterized names are determined at runtime."),
      makeFileTest("tests/b.test.ts", "Parameterized names are determined at runtime."),
      makeFileTest(
        "tests/c.test.ts",
        "The configured command does not select an individual test ID.",
      ),
    ],
  };
  const mixedMd = renderReport(mixed, "markdown");
  expect(mixedMd).toContain("- Targets: 4 selected (1 case-level, 3 file-level fallback)");
  expect(mixedMd).toContain(
    "- File-level fallbacks: 2 × Parameterized names are determined at runtime.; 1 × The configured command does not select an individual test ID.",
  );
  expect(mixedMd.indexOf("- File-level fallbacks:")).toBeLessThan(
    mixedMd.indexOf("| Status | Test |"),
  );
  // Detailed per-test fallback reason remains in the table row
  expect(mixedMd).toContain(
    "Changed file contains tests. (fallback: Parameterized names are determined at runtime.)",
  );

  // File-only report (including missing fallbackReason -> default label)
  const fileOnly = {
    ...base,
    tests: [
      makeFileTest("tests/only-a.test.ts"),
      makeFileTest("tests/only-b.test.ts", "Custom fallback"),
    ],
  };
  const fileOnlyMd = renderReport(fileOnly, "markdown");
  expect(fileOnlyMd).toContain("- Targets: 2 selected (0 case-level, 2 file-level fallback)");
  expect(fileOnlyMd).toContain(
    "- File-level fallbacks: 1 × Custom fallback; 1 × File-level target",
  );

  // Empty report
  const emptyMd = renderReport({ ...base, tests: [], aggregate: "no_tests" }, "markdown");
  expect(emptyMd).toContain("- Targets: 0 selected (0 case-level, 0 file-level)");
  expect(emptyMd).not.toContain("- File-level fallbacks:");
});

it("escapes and caps file-level fallback reasons in markdown summaries", () => {
  const base = sampleReport();
  const template = base.tests[0]!;
  const longReason = "r".repeat(200);
  const makeFile = (idx: number, fallbackReason: string) => ({
    ...template,
    id: `tests/f${idx}.test.ts`,
    displayName: `tests/f${idx}.test.ts`,
    file: `tests/f${idx}.test.ts`,
    granularity: "file" as const,
    selection: {
      changedRanges: [{ startLine: 1, endLine: 2 }],
      reason: "Changed file.",
      fallbackReason,
    },
  });

  const report = {
    ...base,
    tests: [
      makeFile(1, "<script>|a\nb"),
      makeFile(2, longReason),
      makeFile(3, longReason),
      makeFile(4, "Reason 3"),
      makeFile(5, "Reason 4"),
      makeFile(6, "Reason 5"),
      makeFile(7, "Reason 6"),
      makeFile(8, "Reason 7"),
    ],
  };
  const md = renderReport(report, "markdown");
  const fallbackLine = md.split("\n").find((line) => line.startsWith("- File-level fallbacks:"))!;
  expect(fallbackLine).toContain("&lt;script&gt;&#124;a b");
  expect(fallbackLine).not.toContain("<script>");
  expect(fallbackLine).toContain(`${"r".repeat(159)}…`);
  expect(fallbackLine).not.toContain("r".repeat(160));
  expect(fallbackLine).toContain("; +2 more");
});
