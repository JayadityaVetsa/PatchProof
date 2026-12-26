<script setup lang="ts">
import { withBase } from "vitepress";

const steps = [
  {
    title: "Find changed tests",
    description: "PatchProof reads your Git diff and selects the tests you added or changed.",
    link: "/selection/",
  },
  {
    title: "Run both revisions",
    description:
      "PatchProof runs the same tests in two separate Git worktrees, one with the fix and one without.",
    link: "/getting-started/",
  },
  {
    title: "Check the verdict",
    description:
      "Look for an assertion failure before the fix and a pass after it. A setup error leaves the result inconclusive.",
    link: "/statuses/",
  },
];
</script>

<template>
  <main class="landing">
    <section class="intro">
      <div>
        <h1>Does your test<br />catch the <span>bug?</span></h1>
        <p>
          PatchProof runs the same regression test before and after your fix so you can see exactly
          which assertion failed.
        </p>
        <div class="actions">
          <a class="primary" :href="withBase('/getting-started/')"
            >Get started <span aria-hidden="true">→</span></a
          >
          <a :href="withBase('/patchproof-demo.html')" target="_blank" rel="noopener"
            >View demo <span aria-hidden="true">↗</span></a
          >
        </div>
        <small>Works with pytest, Jest and Vitest</small>
      </div>

      <figure>
        <figcaption>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="6" cy="5" r="3" />
            <circle cx="6" cy="19" r="3" />
            <circle cx="18" cy="5" r="3" />
            <path d="M6 8v8M18 8c0 5-5 5-9 5l-3 3" />
          </svg>
          gruns/icecream <span>pytest</span>
        </figcaption>
        <div class="result">
          <p>Expected timer output <code>1.00s</code></p>
          <div class="run failed">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17" /></svg>
            <strong>Before fix</strong><code>05af3e9</code>
            <samp>1000.00ms</samp>
          </div>
          <div class="run">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m5 12 5 5 9-10" /></svg>
            <strong>After fix</strong><code>0a50c21</code>
            <samp>1.00s</samp>
          </div>
        </div>
        <div class="verdict">
          <strong>Proven</strong>
          <a :href="withBase('/benchmarks/timer')">Read case study →</a>
        </div>
      </figure>
    </section>

    <section class="process">
      <h2>How it works</h2>
      <ol>
        <li v-for="(step, i) in steps" :key="step.link">
          <a :href="withBase(step.link)">
            <span class="number">0{{ i + 1 }}</span>
            <h3>{{ step.title }} <span aria-hidden="true">→</span></h3>
            <p>{{ step.description }}</p>
          </a>
        </li>
      </ol>
    </section>

    <section class="resources">
      <div>
        <h2>What does “proven” mean?</h2>
        <p>
          The test failed on an assertion before the fix and passed afterward. Check the failure
          message to confirm it caught the bug you intended.
        </p>
        <a :href="withBase('/pilot/')">Try it on your own fix →</a>
      </div>
      <div>
        <h2>Where do tests run?</h2>
        <p>
          Run PatchProof locally or in GitHub Actions. Review the commands before you approve them.
          No API key or telemetry.
        </p>
        <a :href="withBase('/security/')">Read the security guide →</a>
      </div>
    </section>
  </main>
</template>
