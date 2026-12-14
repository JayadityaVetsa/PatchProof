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
  expect(html.match(/<script>/g)).toHaveLength(1);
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
