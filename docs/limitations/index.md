# Limitations

- PatchProof proves only the selected changed tests against the reported revisions.
- It does not infer product intent or map every production change to a relevant test.
- It does not prove untested behavior or replace complete CI.
- A `proven` test does not prove the full patch correct, secure, or complete.
- File-level fallback is less precise than case-level targeting.
- Historical bases may no longer install on modern toolchains.
- Flaky tests can produce misleading single-run evidence; repeated-run policy is future work.
- Host execution is not containment.

- A custom target command may ignore the requested selector. The verifier cannot authenticate arbitrary runner output. Test hooks and expected-failure wrappers can change the meaning of reported assertions.
- A full implementation can enter the comparison if you explicitly classify production files as test support. Review every support path in `inspect`.
- Per-stream capture is limited to 256,000 bytes for individual targets and 4,000,000 bytes for suites. Truncated runner reports are inconclusive. A large project may need a smaller scope.
- The HTML viewer displays saved evidence. It does not attest to the origin or integrity of that evidence.
