# Contributing

Welcome! Use [Issues](https://github.com/laith-devlm/KomaBot-teams/issues/new/choose) to propose a bot, team or skill, or report a non-security problem. Read our [Code of Conduct](CODE_OF_CONDUCT.md) before participating. Use [SECURITY.md](SECURITY.md) for private security reports.

Fork the repository and create a branch for your template. Proposals are not automatically approved or published to the desktop app.

Templates go in as one folder each. A pull request from a contributor may change only `teams/<slug>/` for its own
template, plus the generated `catalog.json`, `packages/<slug>.md` and that slug's new entries in
`registry/releases.json`. The workflow is configured to check this. The branch ruleset requires `validate` and
`pr-guard` before a merge, with no bypass. See "Checks and branch protection" in [SECURITY.md](SECURITY.md).

1. Read [README.md](README.md), [FORMAT.md](FORMAT.md) and [SECURITY.md](SECURITY.md).
2. Write the template in your own words. Don't paste text from another project. See [docs/ADAPTING.md](docs/ADAPTING.md).
3. Set `author.name` to your display name and `author.github` to the GitHub user name that opens the pull request.
   The catalog generates your GitHub profile link. Use `author.url` for an optional website and set
   `sourceRepository: { name, url }` if the template source lives in another repository. Credit inspiration in the
   template README. Set a `release` version such as `1.0.0` and raise it each time you change the folder.
   A bug fix raises the last number, a new feature the middle one, and a breaking change the first.
4. Run `npm run catalog` (it also appends your release to `registry/releases.json`), then `npm test` and
   `npm run test:scripts`.
5. Open a pull request and fill in the checklist.

## What CI checks on a pull request

The `pr-guard` job runs the **base branch's** copy of the scripts against your pull request, so changing a script in
the pull request doesn't change the checks it is judged by. The base scripts only read and parse your files; they
never import or run them, and dependencies are installed from the base branch with `npm ci --ignore-scripts`.

- **Scope** (`scripts/check-pr-scope.mjs`): only `teams/<slug>/` and that slug's generated files. Workflows,
  `CODEOWNERS`, scripts, schema, `registry/`, package files, `.gitattributes`, docs, `LICENSE` and `NOTICE` are
  maintainer-only, checked both from git's list of changed files and by comparing those files byte by byte with the
  base branch (renames show up as both paths). Official templates are maintainer-only, only maintainers remove a
  template, and you can change a community template only if you are its author.
- **Versions**: a changed template needs a `release` strictly greater than the base branch's; the ledger is
  append-only, and a version recorded there can't come back with other content.
- **Build, validation and output checks**: generated files must equal a fresh build, every template must pass the
  format rules and the content scan, no file or name may carry identifiers of the earlier format, and every catalog
  hash must match its file and the ledger.

The `validate` job runs `npm test` and `npm run test:scripts` from your branch on a pull request, and again on a
push to `main`. `pr-guard` runs on the pull request only. See [SECURITY.md](SECURITY.md).

## Review

Automated checks are an aid, not a guarantee. A maintainer reads every soul, skill, playbook and routine in a pull
request before merging it. A separate ruleset requires a Code Owner review for an outside submission.
`.github/CODEOWNERS` names that reviewer; the file alone does not enforce the review. The review ruleset's GitHub
exception is an account exception for the sole owner. Repository policy limits it to the owner's own pull requests,
so the repository owner can submit those without a second reviewer. That exception does not bypass `validate` or
`pr-guard`. Maintainers decide
which templates are official or featured (`registry/official.json`); a template can't claim either.

Don't edit `catalog.json`, `packages/<slug>.md`, `team.komateam.json` or `registry/releases.json` by hand, and
don't add scripts, binaries or links. CI only checks. It never commits to the repository and never creates releases
or tags.

Contributions are made under the [Apache License 2.0](LICENSE). Submit only text you wrote or have the right to contribute.
