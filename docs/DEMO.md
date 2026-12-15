# Explore a PatchProof report

Use a source checkout for the preview commands. Install the locked dependencies once.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm demo
```

Open `artifacts/patchproof-demo.html` directly. The checkout example uses fictional commits and abbreviated output. No network access or test repository is needed to use the viewer.

1. **Open Runner output** for “Caps discounts at the subtotal”. The old checkout returned −5. The new one passed.
2. **Select Not proven.** The positive balance case already passed on base.
3. **Select Inconclusive.** A missing dependency blocked the coupon test. A runner error tells you nothing about the intended assertion.
4. **Expand Full suite.** A shipping assertion failed on head. The overall result remains `regression` even though two changed tests are proven.
5. **Reset** and search for `cart` to compare the two tests in one file.

## Use your own evidence

With a locally built and installed CLI, run these commands on a trusted feature branch.

```sh
patchproof inspect --head HEAD
patchproof check --head HEAD --format json --output proof.json
patchproof report proof.json --output proof.html
```

A nonzero check can still produce a report. Use `report` with a completed check JSON file. An inspection or setup error does not provide comparable execution evidence. Choose a new HTML filename for each export. Review captured logs before sharing.

For real Git fixtures, run `corepack pnpm build` and `corepack pnpm benchmark:local --runs 1`.
