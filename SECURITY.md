# Security

Treat every template and skill as untrusted text, official or community. Read it before you create the bots, and keep
KomaBot's approval prompts on. This repository takes Markdown, YAML and small pictures only. It doesn't take
executable files, keys, MCP server settings or instructions that weaken approvals.

To report a problem, use GitHub's private vulnerability reporting on this repository. It is enabled. Don't put a live
key in an issue or pull request.

## What the checks do, and don't do

- `scripts/lib/scan.mjs` scans every soul, skill, playbook, routine prompt and README for keys and tokens, invisible
  Unicode, HTML comments, and wording that bypasses approvals, hides actions, sends data or credentials out, grants
  the bot more access, turns routines on, adds MCP servers, reads credential files or runs dangerous commands.
- The scan is deterministic and tuned to avoid false positives, so it can be worded around. It is an aid for the
  reviewer, never a guarantee. **A maintainer reads every contribution before it is merged.**
- Routines always arrive paused (`enabledAfterInstall: false`), and a template can't set anything else. A protected
  import keeps that default. An MCP connection is not configured: it is an unconfigured slot with no credentials, or
  it is refused. That default is not a provider grant, a live Stop, or D04.
- The pull request guard runs the base branch's scripts, limits contributors to their own template folder, and keeps
  tooling, registry and workflows maintainer-only (see [CONTRIBUTING.md](CONTRIBUTING.md)).
- Official and community are labels. Neither grants a template extra permissions; KomaBot must apply the same
  restrictions to both.

## Checks and branch protection

`.github/workflows/validate.yml` is the configured validation.

- `validate` runs on pull requests and on pushes to `main`. It runs `npm test` and `npm run test:scripts`. A push to
  `main` triggers it, and the job can report after the push.
- `pr-guard` runs on pull requests only. It uses the base branch's scripts. The workflow token is read-only
  (`contents: read`). Pull requests use `pull_request`, never `pull_request_target`, so fork code does not receive a
  write token.

On `pull_request`, GitHub runs the pull request's own copy of that workflow, so a rewritten `pr-guard` can still
report green. A green workflow is not enough for an outside submission: a separate ruleset requires a Code Owner
review. `.github/CODEOWNERS` names the reviewer; the file alone does not enforce that review. The checks ruleset
requires `validate` and `pr-guard`, requires a pull request, blocks force pushes and deletions, and has an empty
bypass list. The review ruleset's GitHub exception is an account exception for the sole owner. Repository policy
limits that exception to the owner's own pull requests. It does not bypass the checks. Fork workflows need approval
for every outside contributor. Secret scanning and push protection are on. See section 1 of
[docs/ROADMAP-SECURITY.md](docs/ROADMAP-SECURITY.md).

A direct push to `main` is not a merge path. The ruleset requires a pull request and blocks a force push. `validate`
is still configured for a push to `main` and can report afterward; it is not a substitute for the pre-merge checks.

## Versions and the release ledger

- Every template has a `release` (`1.0.0`, no leading zeros, not `0.0.0`). A pull request that changes anything
  under `teams/<slug>/` must raise it above the base branch's version; the same version or a lower one fails.
- `registry/releases.json` records every `slug@release` ever built, with the SHA-256 of its package and team file.
  The build appends new releases and fails if a template reuses a recorded version with other bytes, or goes below
  the newest recorded version (for example after the folder was removed and added again).
- The ledger is append-only. The pull request guard compares it with the base branch and fails, for maintainers too,
  if an entry is removed or its hashes change. Contributors may only add entries for the templates they change.

## Integrity

Each catalog entry carries the template `version`, the SHA-256 of its generated package and team file, and a
`pictureSha256` for every avatar picture. `scripts/check-outputs.mjs` checks every hash against the file on disk
and against the ledger.

Hashes cover exact bytes. `.gitattributes` keeps every text file LF in every checkout (Windows included) and marks
pictures binary, so a checkout never changes a hashed file; a file with CRLF line endings fails the checks.

What the hashes don't cover:

- `catalog.json` itself isn't signed or hashed anywhere. Whoever can change it can change the hashes in it. A consumer
  must resolve `main` to a commit SHA once and fetch the catalog and every file from that commit, so the catalog and
  the files come from one immutable snapshot. Git's commit IDs are the trust anchor, not the catalog.
- Source files that don't reach a package (a free-form body in `team.md` without the standard sections, and
  `README.md`) aren't hashed; they change nothing a consumer installs.
- `registry/revoked.json` and `registry/releases.json` are trusted as served from that same commit.

## Removing an unsafe template

1. Add an entry to `registry/revoked.json`: `{ "slug": "...", "release": "1.0.0", "sha256": "<package hash>",
   "reason": "...", "date": "YYYY-MM-DD" }`.
   - With `release`, the entry covers that release whatever its bytes, so it can't come back under the same version.
     A `sha256` next to it must be that release's package hash in the ledger, or the build fails.
   - With only `sha256`, it covers any release whose package has that hash.
   - With neither, it covers every release of the slug.
2. Run `npm run catalog`. The revoked release leaves `catalog.json`, and its package and team file are removed. It
   stays in the ledger, so its version can't be reused. `scripts/check-outputs.mjs` fails if a revoked release is
   still listed.
3. Merge to `main`. Optionally remove the folder too, or fix it and publish a higher `release`.

Readers that keep the revoked list can also refuse a release they cached earlier. KomaBot 0.2.67 does that check
for a registry install at the pinned commit. An anonymous client resolved `refs/heads/main` to that same pin and read
`registry/revoked.json` and `registry/releases.json` from it. That snapshot is not a live withdrawal event. Runtime
provider grants and Stop remain unqualified. See [docs/KOMA_COMPATIBILITY.md](docs/KOMA_COMPATIBILITY.md).
