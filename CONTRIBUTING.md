# Contributing

Templates go in as one folder each. A pull request from a contributor may change only `teams/<slug>/` for its own
template, plus the generated `catalog.json` and `packages/<slug>.md` for that slug. CI enforces this.

1. Read [README.md](README.md), [FORMAT.md](FORMAT.md) and [SECURITY.md](SECURITY.md).
2. Write the template in your own words. Don't paste text from another project. See [docs/ADAPTING.md](docs/ADAPTING.md).
3. Set `author.name` and `author.github` (your GitHub user name; it must match the account that opens the pull request),
   and a `release` version. Raise `release` every time you change the template.
4. Run `npm run catalog`, then `npm test` and `npm run test:scripts`.
5. Open a pull request and fill in the checklist.

## What CI checks on a pull request

The `pr-guard` job runs the **base branch's** copy of the scripts against your pull request, so changing a script in
the pull request doesn't change the checks it is judged by.

- **Scope** (`scripts/check-pr-scope.mjs`): only `teams/<slug>/` and that slug's generated files. Scripts, schema,
  `registry/`, `.github/`, `package.json`, `package-lock.json`, docs, `LICENSE`, `NOTICE` and `CODEOWNERS` are
  maintainer-only. Official templates are maintainer-only. You can change a community template only if you are its
  author. A changed template needs a new `release`.
- **Build, validation and output checks**: generated files must equal a fresh build, every template must pass the
  format rules and the content scan, and every catalog hash must match its file.

The `validate` job also runs `npm test` and `npm run test:scripts` from your branch.

## Review

Automated checks are an aid, not a guarantee. A maintainer reads every soul, skill, playbook and routine in a pull
request before merging it, and `.github/CODEOWNERS` requires that review. Maintainers decide which templates are
official or featured (`registry/official.json`); a template can't claim either.

Don't edit `catalog.json`, `packages/<slug>.md` or `team.komateam.json` by hand, and don't add scripts, binaries or links.
CI only checks. It never commits to the repository and never creates releases or tags.

Contributions are made under the [Apache License 2.0](LICENSE). Submit only text you wrote or have the right to contribute.
