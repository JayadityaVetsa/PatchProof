# Installation and first proof

## Requirements

- Git.
- Node.js 22 or 24 for the packaged CLI.
- A repository using pytest, Jest, or Vitest.
- Two different Git revisions: a base and a head.

## Open the interactive demo

Explore sample evidence in the [online demo](/patchproof-demo.html). To generate the same report locally, use a Node.js version that meets the [workspace requirements](/compatibility/#node-js). From a source checkout, run `corepack pnpm install --frozen-lockfile` followed by `corepack pnpm demo`. Open `artifacts/patchproof-demo.html`. The [demo guide](../DEMO.md) walks through the sample.

## Install the CLI

::: code-group

```powershell [Windows]
npm install --global @jayadityavetsa/patchproof
patchproof --version
```

```sh [macOS / Linux]
npm install --global @jayadityavetsa/patchproof
patchproof --version
```

```sh [No global install]
npx --yes @jayadityavetsa/patchproof inspect --base origin/main --head HEAD
```

:::

## Run safely

```sh
git fetch origin
patchproof inspect --base origin/main --head HEAD
patchproof check --base origin/main --head HEAD
```

`inspect` reads Git and source files but does not install dependencies or run project commands. `check` shows its command plan and asks for consent before execution.

Do not run from `main` while comparing `main` to itself. Check out the feature branch first.

## Read the result

- `proven`: the test failed as an assertion on base and passed on head.
- `not_proven`: the test passed on both revisions.
- `still_failing`: the test asserted on both revisions.
- `inconclusive`: execution was not trustworthy.

Continue with [test selection](/selection/) and [statuses](/statuses/).
