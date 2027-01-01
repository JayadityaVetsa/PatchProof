# Compatibility

## Node.js

For the packaged CLI (`npm install` or `npx`), use Node.js 22 or 24. The npm package declares a broader range (`>=22`) in `engines.node`.

For source builds, including the local demo, the workspace requires a Node.js version matching `^22.18.0 || ^24.11.0 || >=26.0.0`.

CI tests Node.js 22 and 24 on Linux, Windows, and macOS. The package acceptance job runs on Node.js 24. These jobs do not establish an exact minimum Node.js version for the CLI.

## Other release targets

- Python 3.10 through 3.14.
- Linux, Windows, and macOS.
- pytest, Jest, and Vitest.
- npm, pnpm, Yarn, and Bun lockfile detection.
- One configured project per invocation.

Dynamic test generation, unusual monorepos, unsupported runners, historical dependency failures, and ambiguous output may require explicit configuration or become `inconclusive`.
