---
layout: home
title: PatchProof
titleTemplate: Prove regression tests against the real base revision
description: Prove that a changed pytest, Jest, or Vitest regression test fails before a fix and passes after it.
hero:
  name: PatchProof
  text: Would your AI-written test catch the bug?
  tagline: Run the same regression test before and after the fix. See the exact assertion that failed. Works with pytest, Jest and Vitest.
  actions:
    - theme: brand
      text: Run a proof in 5 minutes
      link: /getting-started/
    - theme: alt
      text: Explore the interactive report
      link: /patchproof-demo.html
      target: _blank
    - theme: alt
      text: Contribute a fix
      link: https://github.com/JayadityaVetsa/PatchProof/labels/good%20first%20issue
features:
  - title: Real before-and-after evidence
    details: Transplants the changed test onto the actual base revision, then compares it with head.
  - title: Review before running
    details: Read-only GitHub permissions, temporary worktrees, bounded output, and no required secrets.
  - title: Deterministic verdicts
    details: No model decides the result. See the failure and pass behind each verdict.
---

<section class="pp-section">
<p class="pp-kicker">A real regression in IceCream</p>
<h2>Both builds passed. One printed 1000.00ms.</h2>
<p class="pp-lede">The new test expected 1.00s. PatchProof ran it on the old timer, captured the assertion failure and verified that the same test passed after the fix.</p>

[Read the timer replay](/benchmarks/timer) · [Explore 30 upstream projects](/benchmarks/community) · [Review with your coding agent](/ai-agents/review)

<div class="pp-proof-grid">
  <article class="pp-proof-card"><span>1</span><strong>Find the changed test</strong><p>Diff-aware adapters identify added and materially changed pytest, Jest, and Vitest cases.</p></article>
  <article class="pp-proof-card"><span>2</span><strong>Replay the test</strong><p>The test-side patch is transplanted onto an isolated worktree of the real base revision—never the production fix.</p></article>
  <article class="pp-proof-card"><span>3</span><strong>Compare outcomes</strong><p>Base assertion failure plus head pass can become <code>proven</code>; uncertainty stays <code>inconclusive</code>.</p></article>
</div>
</section>

<section class="pp-section">
<p class="pp-kicker">Evidence you can inspect</p>
<h2>Read the result for each test (sample).</h2>

<div class="pp-terminal">
  <div class="pp-terminal-bar"><i></i><i></i><i></i></div>
  <pre><span class="muted">$</span> patchproof check --base origin/main --head HEAD
PatchProof 0.1.2
Base: 41e8c91b0f21
Head: a02f7d43c8aa
<span class="ok">PROVEN</span> tests/orders.test.ts::rejects negative quantity
base: assertion_failure
head: pass
Aggregate: <span class="ok">PROVEN</span></pre>

</div>
</section>

<section class="pp-section">
<p class="pp-kicker">Designed for trust</p>
<h2>Review evidence where your tests run.</h2>
<div class="pp-trust-grid">
  <article class="pp-trust-card"><b>3 frameworks</b><p>pytest, Jest, and Vitest with case-aware selection and conservative fallback.</p></article>
  <article class="pp-trust-card"><b>3 operating systems</b><p>Continuously exercised on Linux, macOS, and Windows with Node.js 22 and 24.</p></article>
  <article class="pp-trust-card"><b>Runs locally</b><p>No telemetry, API key, required AI model, or external proof service.</p></article>
</div>
</section>

<section class="pp-section">
<p class="pp-kicker">Built for honest automation</p>
<h2>What a proven test tells you</h2>
<p class="pp-lede">PatchProof does not claim the whole patch is correct. It verifies one valuable fact with reproducible evidence: the submitted test distinguishes the fixed implementation from its base. Opt-in reason checks can also require the base failure to match the intended assertion exactly.</p>

Explore the [public historical benchmarks](/benchmarks/), read the [security model](/security/), or see [how PatchProof compares](/comparisons/) with mutation testing and coverage.

</section>

<section class="pp-cta">
  <div><h2>Make “the test passes” mean more.</h2><p>Inspect first, approve the commands, then produce deterministic evidence locally or in GitHub Actions.</p></div>
  <a href="/PatchProof/getting-started/">Run your first proof →</a>
</section>
