# Release Checklist

## Code and evidence

- [ ] `corepack pnpm check`
- [ ] `corepack pnpm acceptance:package`
- [ ] `corepack pnpm release:verify`
- [ ] Cross-platform Node and Python matrices pass.
- [ ] CodeQL and dependency review pass.
- [ ] Demonstration PRs cover public statuses.
- [ ] Historical-repository trials and limitations are recorded.

## Privacy and security

- [ ] Repository, Action bundle, tarball, reports, and artifacts pass the privacy scan.
- [ ] Private vulnerability reporting is enabled.
- [ ] Secret scanning and push protection are enabled where available.
- [ ] Third-party Actions are pinned to immutable SHAs.
- [ ] Release workflow uses the protected `npm-release` environment.

## Package and release

- [ ] `version.json` contains the intended release version. Read it with `node -p "require('./version.json').version"` and refer to that value as `VERSION` in the checks below; do not hardcode the version in this checklist.
- [ ] The CLI package version in `packages/cli/package.json` equals `VERSION`, so the package identity is `"@jayadityavetsa/patchproof@$VERSION"`.
- [ ] Tarball contents are manually reviewed.
- [ ] npm account has two-factor authentication.
- [ ] First scoped package publication is confirmed interactively.
- [ ] npm trusted publishing is configured for `.github/workflows/release.yml`.
- [ ] The verified tag `v$VERSION` points at the verified commit.
- [ ] After publishing, the registry version matches `VERSION`: run `npm view "@jayadityavetsa/patchproof@latest" version` for a stable release, or `npm view "@jayadityavetsa/patchproof@alpha" version` for an alpha prerelease.
- [ ] GitHub release contains the tarball, SHA256 checksums, SBOM, notes, and known limitations.
