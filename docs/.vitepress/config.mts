import { defineConfig } from "vitepress";

const description =
  "Check whether an AI-generated regression test catches the original bug with pytest, Jest or Vitest.";

export default defineConfig({
  title: "PatchProof",
  description,
  base: "/PatchProof/",
  cleanUrls: true,
  lastUpdated: true,
  sitemap: { hostname: "https://jayadityavetsa.github.io/PatchProof/" },
  head: [
    ["link", { rel: "icon", type: "image/png", href: "/PatchProof/patchproof.png" }],
    ["link", { rel: "canonical", href: "https://jayadityavetsa.github.io/PatchProof/" }],
    ["meta", { property: "og:title", content: "PatchProof" }],
    ["meta", { property: "og:description", content: description }],
    ["meta", { property: "og:type", content: "website" }],
    [
      "meta",
      {
        property: "og:url",
        content: "https://jayadityavetsa.github.io/PatchProof/",
      },
    ],
    ["meta", { name: "twitter:card", content: "summary_large_image" }],
    [
      "meta",
      {
        property: "og:image",
        content: "https://jayadityavetsa.github.io/PatchProof/og.png",
      },
    ],
    [
      "meta",
      {
        name: "twitter:image",
        content: "https://jayadityavetsa.github.io/PatchProof/og.png",
      },
    ],
    [
      "script",
      { type: "application/ld+json" },
      JSON.stringify({
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "PatchProof",
        applicationCategory: "DeveloperApplication",
        operatingSystem: "Linux, macOS, Windows",
        softwareVersion: "0.1.2",
        license: "https://www.apache.org/licenses/LICENSE-2.0",
        codeRepository: "https://github.com/JayadityaVetsa/PatchProof",
        downloadUrl: "https://www.npmjs.com/package/@jayadityavetsa/patchproof",
        description,
      }),
    ],
  ],
  themeConfig: {
    logo: "/patchproof.png",
    search: { provider: "local" },
    nav: [
      { text: "Guide", link: "/getting-started/" },
      { text: "Reference", link: "/cli/" },
      { text: "Benchmarks", link: "/benchmarks/" },
      { text: "Demo", link: "/patchproof-demo.html", target: "_blank" },
    ],
    sidebar: [
      {
        text: "Start",
        items: [
          { text: "What PatchProof proves", link: "/" },
          { text: "Installation and first proof", link: "/getting-started/" },
          { text: "How test selection works", link: "/selection/" },
          { text: "Statuses and exit codes", link: "/statuses/" },
        ],
      },
      {
        text: "Use",
        items: [
          { text: "CLI reference", link: "/cli/" },
          { text: "Configuration", link: "/configuration/" },
          { text: "pytest", link: "/frameworks/pytest" },
          { text: "Jest and Vitest", link: "/frameworks/javascript" },
          { text: "GitHub Action", link: "/github-action/" },
          { text: "Review an AI-written test", link: "/ai-agents/review" },
          { text: "AI coding agents", link: "/ai-agents/" },
        ],
      },
      {
        text: "Trust",
        items: [
          { text: "Security", link: "/security/" },
          { text: "Privacy", link: "/privacy/" },
          { text: "Compatibility", link: "/compatibility/" },
          { text: "Limitations", link: "/limitations/" },
          { text: "Troubleshooting", link: "/troubleshooting/" },
        ],
      },
      {
        text: "Evidence",
        items: [
          { text: "Benchmarks", link: "/benchmarks/" },
          { text: "30 upstream replays", link: "/benchmarks/community" },
          { text: "Timer case study", link: "/benchmarks/timer" },
          { text: "pycountry case study", link: "/benchmarks/pycountry" },
          { text: "Compared with adjacent tools", link: "/comparisons/" },
          { text: "Roadmap", link: "/roadmap/" },
          { text: "FAQ", link: "/faq/" },
        ],
      },
    ],
    socialLinks: [{ icon: "github", link: "https://github.com/JayadityaVetsa/PatchProof" }],
    footer: {
      message:
        '<a href="https://www.npmjs.com/package/@jayadityavetsa/patchproof">npm</a> · <a href="https://github.com/JayadityaVetsa/PatchProof/blob/main/CONTRIBUTING.md">Contribute</a>',
      copyright: "Apache-2.0",
    },
  },
});
