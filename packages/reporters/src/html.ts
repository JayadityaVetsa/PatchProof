import type {
  PatchProofReport,
  ProcessEvidence,
  Diagnostic,
  TestStatus,
} from "@patchproof/adapter-api";
import { sampleReport } from "./sample.js";
import { style, controls } from "./viewer.js";
import { caseLines } from "./cases.js";

const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const label = (s: string) => escape(s.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase()));
const duration = (ms: number) => (ms < 1000 ? ms + " ms" : (ms / 1000).toFixed(2) + " s");
const guidance: Record<TestStatus, string> = {
  proven:
    "The test failed an assertion on base and passed on head. Review the failure to confirm it caught the intended bug.",
  not_proven:
    "The evidence does not establish a regression. Check the failure rule or make the test exercise the changed behavior.",
  still_failing: "The assertion failed on both revisions. Inspect the head failure before merging.",
  inconclusive:
    "Execution could not establish proof. Resolve the runner or selection issue and repeat the check.",
};
function notices(items: readonly Diagnostic[]) {
  return items
    .map(
      (d) =>
        `<p class="notice"><b>${escape(d.code)}</b> ${escape(d.summary)} ${escape(d.remediation ?? "")}</p>`,
    )
    .join("");
}
function caseDetails(run?: ProcessEvidence) {
  const [heading, ...cases] = caseLines(run);
  return heading
    ? `<div class="case-outcomes"><small>${escape(heading)}</small><ul>${cases.map((item) => `<li>${escape(item)}</li>`).join("")}</ul></div>`
    : "";
}
function pair(base?: ProcessEvidence, head?: ProcessEvidence) {
  return `<div class="pair">${[base, head]
    .map(
      (
        run,
        i,
      ) => `<section class="run"><div class="meta">${i ? "Head" : "Base"} <span>${run ? duration(run.durationMs) : "—"}</span></div>
 <strong class="verdict ${run?.outcome === "pass" ? "proven" : "still_failing"}">${run ? label(run.outcome) : "Not run"}</strong>
 ${run ? `<code>${escape(run.command.display)}</code><small>Exit ${run.exitCode ?? "—"}${run.truncated ? " · Output truncated" : ""}</small>` : ""}${caseDetails(run)}</section>`,
    )
    .join("")}</div>
 <details><summary>Runner output</summary>${[base, head].map((run, i) => `<b>${i ? "Head" : "Base"}</b><pre>${escape([run?.stdout, run?.stderr].filter(Boolean).join("\n") || "No output")}</pre>`).join("")}</details>`;
}
function page(r: PatchProofReport, demo: boolean) {
  const statuses = Object.keys(guidance) as TestStatus[];
  const sha = (id: string) => escape(id.slice(0, 8));
  const count = (status: TestStatus) => r.tests.filter((t) => t.status === status).length;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>PatchProof · ${demo ? "Interactive demo" : "Regression evidence"}</title><style>${style}</style></head>
<body><header><div class="wrap bar"><strong class="brand"><svg width="30" height="32" viewBox="0 0 32 32" aria-hidden="true"><path d="M3 2h18l8 8v20H3z" fill="#bbf29c"/><path d="M21 2v8h8M9 17l5 5 9-10" stroke="#102f2d" stroke-width="3" fill="none"/></svg>PatchProof</strong><span>${demo ? "Interactive demo · Sample data" : "Offline report"}</span><button id="print">Print report</button></div></header>
<main class="wrap">
<div class="context"><span>${escape(r.repository.projectRoot === "." ? "Repository" : r.repository.projectRoot)}</span> / ${r.execution.adapter === "javascript" ? "JavaScript" : "Python"} · ${duration(r.execution.durationMs)} <code>${sha(r.repository.baseSha)} → ${sha(r.repository.headSha)}</code></div>
<div class="heading"><h1>Regression evidence</h1><span class="badge ${escape(r.aggregate)}">${label(r.aggregate)}</span></div>
<p>${count("proven")} of ${r.tests.length} changed targets proven. ${r.suite.status === "regression" ? "The full suite passed on base and failed on head." : "Suite outcome · " + label(r.suite.status)}</p>
${notices(r.diagnostics)}
<div class="filters" aria-label="Filter by result">${statuses.map((s) => `<button class="${s}" data-filter="${s}" aria-pressed="false"><i></i>${label(s)} <b>${count(s)}</b></button>`).join("")}</div>
<details class="suite"><summary>Full suite <b>${label(r.suite.status)}</b></summary>${notices(r.suite.diagnostics)}${pair(r.suite.base, r.suite.head)}</details>
<div class="workspace"><aside><div class="tools"><input type="search" aria-label="Search tests" placeholder="Search tests or files"><button id="reset">Reset</button></div>
<div class="meta"><span id="matches" aria-live="polite">${r.tests.length} of ${r.tests.length} targets</span></div>
<div class="rows">${r.tests.map((t, i) => `<button class="row ${escape(t.status)}" data-status="${escape(t.status)}" aria-pressed="${i === 0}"><span><i></i>${label(t.status)}</span><strong>${escape(t.displayName)}</strong><code>${escape(t.file)}</code></button>`).join("")}</div></aside>
<div class="detail" aria-live="polite"><div id="empty" hidden><h2>${r.tests.length ? "No matching tests" : "No eligible changes"}</h2><p>${r.tests.length ? "Reset the filters to show all tests." : "Check the selected revisions and test patterns."}</p></div>
${r.tests
  .map(
    (
      t,
      i,
    ) => `<article ${i ? "hidden" : ""}><span class="badge ${escape(t.status)}">${label(t.status)}</span><h2>${escape(t.displayName)}</h2>
<code>${escape(t.file)}${t.selection.sourceRange ? ":" + t.selection.sourceRange.startLine + "–" + t.selection.sourceRange.endLine : ""} · ${label(t.granularity)} level</code>
<code class="print-id">ID · ${escape(t.id)}</code>
<p class="advice">${t.status === "not_proven" && t.base?.outcome === "pass" && t.head?.outcome === "pass" ? "This test already passed on base. Add an assertion that exercises the fix." : guidance[t.status]}</p>
${notices(t.diagnostics)}${pair(t.base, t.head)}
<details><summary>Why this target?</summary><p>${escape(t.selection.reason)} ${escape(t.selection.fallbackReason ?? "")}</p><code>Changed lines · ${t.selection.changedRanges.map((range) => range.startLine + "–" + range.endLine).join(", ") || "None"}</code></details></article>`,
  )
  .join("")}
</div></div>
<footer>PatchProof ${escape(r.tool.version)} · ${escape(r.execution.startedAt)}<p>${r.limitations.map(escape).join(" ")}</p></footer>
</main><script>${controls}</script></body></html>`;
}

export function renderHtml(report: PatchProofReport): string {
  return page(report, false);
}
export function renderDemo(): string {
  return page(sampleReport(), true);
}
