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

it("renders bounded case observations by revision without changing the verdict", () => {
  const r = sampleReport();
  const target = r.tests[0]!;
  const modified = {
    ...r,
    tests: [
      {
        ...target,
        status: "inconclusive" as const,
        base: {
          ...target.base!,
          pytestCases: {
            total: 21,
            outcomes: [
              "assertion" as const,
              "exception" as const,
              ...Array<"pass">(18).fill("pass"),
            ],
          },
        },
        head: { ...target.head!, pytestCases: { total: 2, outcomes: ["pass", "pass"] as const } },
      },
    ],
  };
  expect(parseReport(renderReport(modified, "json"))).toEqual(modified);
  expect(parseReport(renderReport(r, "json"))).toEqual(r);
  for (const output of [
    renderHtml(modified),
    renderReport(modified, "text"),
    renderReport(modified, "markdown"),
  ]) {
    expect(output).toContain("Case 1: Assertion failure");
    expect(output).toContain("Case 2: Runtime exception");
    expect(output).toContain("Case 1: Pass");
    expect(output).toContain("1 additional cases omitted");
    expect(output).toContain("not matched across revisions");
  }
  const invalid = {
    ...modified,
    tests: [
      {
        ...modified.tests[0]!,
        base: { ...modified.tests[0]!.base, pytestCases: { total: 1, outcomes: ["<script>"] } },
      },
    ],
  };
  expect(() => parseReport(JSON.stringify(invalid))).toThrow();
});
