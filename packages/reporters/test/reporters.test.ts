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

it("searches offline HTML report entries by canonical test ID while preserving text search", () => {
  const r = sampleReport();
  const base = r.tests[0]!;
  const targets = [
    {
      ...base,
      status: "proven" as const,
      id: "tests/auth/tokens.test.ts::Auth > rejects expired token with clock skew",
      displayName: "rejects expired token with clock skew",
      file: "tests/auth/tokens.test.ts",
    },
    {
      ...base,
      status: "proven" as const,
      id: "tests/auth/tokens.test.ts::Auth > rejects expired token",
      displayName: "rejects expired token",
      file: "tests/auth/tokens.test.ts",
    },
    {
      ...base,
      status: "not_proven" as const,
      id: 'tests/auth/test_session.py::TestCookie::test_expired[utc+00:00, "strict"]',
      displayName: "rejects expired token",
      file: "tests/auth/test_session.py",
    },
    {
      ...base,
      status: "proven" as const,
      id: 'packages/core/test/parser.test.ts::Parser > edge-cases (a/b): handles <tag> & "quotes"',
      displayName: "handles special chars",
      file: "packages/core/test/parser.test.ts",
    },
  ];
  const html = renderHtml({ ...r, tests: targets });
  expect(html).toContain(
    'data-id="packages/core/test/parser.test.ts::Parser &gt; edge-cases (a/b): handles &lt;tag&gt; &amp; &quot;quotes&quot;"',
  );
  expect(html).not.toContain("<tag>");

  const rows = targets.map((t, i) => {
    const attrs: Record<string, string> = { "aria-pressed": String(i === 0) };
    return {
      hidden: false,
      textContent: `${t.status.replaceAll("_", " ")} ${t.displayName} ${t.file}`,
      dataset: { status: t.status, id: t.id },
      setAttribute(name: string, value: string) {
        attrs[name] = value;
      },
      getAttribute(name: string) {
        return attrs[name];
      },
    };
  });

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

  // Full canonical ID match takes precedence over longer prefix-collision IDs.
  input.value = targets[1]!.id;
  input.oninput();
  expect(rows.map((row) => row.hidden)).toEqual([true, false, true, true]);
  expect(rows.map((row) => row.getAttribute("aria-pressed"))).toEqual([
    "false",
    "true",
    "false",
    "false",
  ]);
  expect(panels.map((p) => p.hidden)).toEqual([true, false, true, true]);
  expect(panels.map((p) => p.dataset.matches)).toEqual(["false", "true", "false", "false"]);
  expect(matches.textContent).toBe("1 of 4 targets");

  // Exact canonical ID search (with surrounding whitespace and mixed case) disambiguates duplicate names.
  input.value = `  ${targets[2]!.id.toUpperCase()}  `;
  input.oninput();
  expect(rows.map((row) => row.hidden)).toEqual([true, true, false, true]);
  expect(rows.map((row) => row.getAttribute("aria-pressed"))).toEqual([
    "false",
    "false",
    "true",
    "false",
  ]);
  expect(panels.map((p) => p.hidden)).toEqual([true, true, false, true]);
  expect(panels.map((p) => p.dataset.matches)).toEqual(["false", "false", "true", "false"]);
  expect(matches.textContent).toBe("1 of 4 targets");
  expect(empty.hidden).toBe(true);

  // Status filter intersects with canonical ID search.
  filter.onclick();
  expect(panels.map((p) => p.hidden)).toEqual([true, true, true, true]);
  expect(panels.map((p) => p.dataset.matches)).toEqual(["false", "false", "false", "false"]);
  expect(matches.textContent).toBe("0 of 4 targets");
  expect(empty.hidden).toBe(false);

  // Reset restores all rows and selects the first target.
  reset.onclick();
  expect(matches.textContent).toBe("4 of 4 targets");
  expect(rows[0]!.getAttribute("aria-pressed")).toBe("true");
  expect(panels.map((p) => p.dataset.matches)).toEqual(["true", "true", "true", "true"]);
  expect(empty.hidden).toBe(true);

  // Partial display name search still finds all matching targets.
  input.value = "rejects expired token";
  input.oninput();
  expect(rows.map((row) => row.hidden)).toEqual([false, false, false, true]);
  expect(matches.textContent).toBe("3 of 4 targets");

  // File path search still works.
  input.value = "packages/core/test/parser.test.ts";
  input.oninput();
  expect(rows.map((row) => row.hidden)).toEqual([true, true, true, false]);
  expect(matches.textContent).toBe("1 of 4 targets");

  // Exact ID containing punctuation and HTML-escaped characters matches only its row.
  input.value = targets[3]!.id;
  input.oninput();
  expect(rows.map((row) => row.hidden)).toEqual([true, true, true, false]);
  expect(panels[3]!.hidden).toBe(false);
  expect(matches.textContent).toBe("1 of 4 targets");
});

it("summarizes case vs file fallback counts at the top of markdown reports", () => {
  const base = sampleReport();
  const caseTest = base.tests[0]!;
  const makeFileTest = (
    id: string,
    fallbackReason?: string,
    reason = "Changed file contains tests.",
  ) => ({
    ...caseTest,
    id,
    displayName: id,
    file: id,
    granularity: "file" as const,
    selection: {
      changedRanges: [{ startLine: 1, endLine: 2 }],
      reason,
      ...(fallbackReason !== undefined ? { fallbackReason } : {}),
    },
  });

  // All-case report
  const allCaseMd = renderReport(base, "markdown");
  expect(allCaseMd).toContain("- Targets: 5 selected (5 case-level, 0 file-level)");
  expect(allCaseMd).not.toContain("- File-level fallbacks:");
  expect(allCaseMd.indexOf("- Targets:")).toBeLessThan(allCaseMd.indexOf("| Status | Test |"));

  // Deleted test file has file granularity and no fallbackReason, so it is not counted as a fallback.
  const deletedOnly = {
    ...base,
    tests: [
      caseTest,
      makeFileTest(
        "tests/deleted.test.ts",
        undefined,
        "The test file was deleted and cannot be evaluated.",
      ),
    ],
  };
  const deletedOnlyMd = renderReport(deletedOnly, "markdown");
  expect(deletedOnlyMd).toContain("- Targets: 2 selected (1 case-level, 1 file-level)");
  expect(deletedOnlyMd).not.toContain("fallback)");
  expect(deletedOnlyMd).not.toContain("- File-level fallbacks:");

  // Mixed report (1 case + 1 deleted file + 3 file-level fallbacks across 2 reasons)
  const mixed = {
    ...base,
    tests: [
      caseTest,
      makeFileTest(
        "tests/deleted.test.ts",
        undefined,
        "The test file was deleted and cannot be evaluated.",
      ),
      makeFileTest("tests/a.test.ts", "Parameterized names are determined at runtime."),
      makeFileTest("tests/b.test.ts", "Parameterized names are determined at runtime."),
      makeFileTest(
        "tests/c.test.ts",
        "The configured command does not select an individual test ID.",
      ),
    ],
  };
  const mixedMd = renderReport(mixed, "markdown");
  expect(mixedMd).toContain("- Targets: 5 selected (1 case-level, 4 file-level, 3 fallback)");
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

  // Empty report
  const emptyMd = renderReport({ ...base, tests: [], aggregate: "no_tests" }, "markdown");
  expect(emptyMd).toContain("- Targets: 0 selected (0 case-level, 0 file-level)");
  expect(emptyMd).not.toContain("- File-level fallbacks:");
});

it("escapes, groups by full normalized reason, and caps file-level fallback reasons in markdown summaries", () => {
  const base = sampleReport();
  const template = base.tests[0]!;
  const prefix159 = "r".repeat(159);
  const longReasonA = `${prefix159} alpha`;
  const longReasonB = `${prefix159} beta`;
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
      makeFile(2, longReasonA),
      makeFile(3, longReasonA),
      makeFile(4, longReasonB),
      makeFile(5, longReasonB),
      makeFile(6, "Reason 3"),
      makeFile(7, "Reason 4"),
      makeFile(8, "Reason 5"),
      makeFile(9, "Reason 6"),
    ],
  };
  const md = renderReport(report, "markdown");
  const fallbackLine = md.split("\n").find((line) => line.startsWith("- File-level fallbacks:"))!;
  expect(fallbackLine).toContain("&lt;script&gt;&#124;a b");
  expect(fallbackLine).not.toContain("<script>");
  // Two reasons sharing the first 159 characters stay distinct (two 2 × entries, not merged into 4 ×).
  expect(fallbackLine.match(new RegExp(`2 × ${prefix159}…`, "g"))).toHaveLength(2);
  expect(fallbackLine).not.toContain(`${prefix159} alpha`);
  expect(fallbackLine).toContain("; +2 more");
});
