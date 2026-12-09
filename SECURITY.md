# Security

Treat every template and skill as untrusted text, official or community. Read it before you create the bots, and keep
KomaBot's approval prompts on. This repository takes Markdown, YAML and small pictures only. It doesn't take
executable files, keys, MCP server settings or instructions that weaken approvals.

To report a problem, use GitHub's private vulnerability reporting on this repository. Don't put a live key in an issue
or pull request.

## What the checks do, and don't do

- `scripts/lib/scan.mjs` scans every soul, skill, playbook, routine prompt and README for keys and tokens, invisible
  Unicode, HTML comments, and wording that bypasses approvals, hides actions, sends data or credentials out, grants
  the bot more access, turns routines on, adds MCP servers, reads credential files or runs dangerous commands.
- The scan is deterministic and tuned to avoid false positives, so it can be worded around. It is an aid for the
  reviewer, never a guarantee. **A maintainer reads every contribution before it is merged.**
- Routines always arrive paused (`enabledAfterInstall: false`), and a template can't set anything else.
- The pull request guard runs the base branch's scripts, limits contributors to their own template folder, and keeps
  tooling, registry and workflows maintainer-only (see [CONTRIBUTING.md](CONTRIBUTING.md)).
- Official and community are labels. Neither grants a template extra permissions; KomaBot must apply the same
  restrictions to both.

## Integrity

Each catalog entry carries the template `version` and the SHA-256 of its generated package and team file. Consumers
should fetch `catalog.json` and the files from one pinned commit SHA and refuse any file whose hash doesn't match.

## Removing an unsafe template

1. Add an entry to `registry/revoked.json`: `{ "slug": "...", "release": "1.0.0", "sha256": "<package hash>",
   "reason": "...", "date": "YYYY-MM-DD" }`. Leave out `release` and `sha256` to revoke every release of the slug.
2. Run `npm run catalog`. The revoked release leaves `catalog.json`, and its package and team file are removed.
   `scripts/check-outputs.mjs` fails if a revoked release is still listed.
3. Merge to `main`. Optionally remove the folder too, or fix it and publish a new `release`.

Readers that keep the revoked list can also refuse a release they cached earlier. KomaBot doesn't do this yet; see
[docs/ROADMAP-SECURITY.md](docs/ROADMAP-SECURITY.md).
