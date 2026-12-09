# Security roadmap

What this repository enforces today is in [SECURITY.md](../SECURITY.md) and [CONTRIBUTING.md](../CONTRIBUTING.md). This
page lists what is still open: GitHub settings a maintainer has to turn on, format work, and the changes KomaBot itself
needs before it can offer these templates safely.

## 1. GitHub settings to turn on (maintainer, by hand)

**Status (9 December 2026): not on.** GitHub Actions doesn't run on this account until its billing is fixed, and no
ruleset exists yet, so none of the checks below binds anything on GitHub today. Everything in this section is code
that waits for these settings.

Why the settings matter: on `pull_request`, GitHub runs the pull request's own copy of
`.github/workflows/validate.yml`. A pull request can rewrite the `pr-guard` job to always pass, delete it, or add a
workflow of its own. The scope check flags any change under `.github/` by a non-maintainer, but a rewritten workflow
simply doesn't run it. Only a required status check plus a required Code Owners review closes this: the rewritten
workflow can still report a green `pr-guard`, but the change to `.github/` can't merge without the maintainer's
review. The maintainer must therefore read every change to `.github/`, `scripts/`, `registry/` and package files
before approving.

The workflow and `.github/CODEOWNERS` only protect `main` once these are on. Settings → Rules → Rulesets → New branch
ruleset (or Settings → Branches → branch protection rule):

- Target: the default branch (`main`). Enforcement: Active.
- **Restrict deletions** and **Block force pushes**.
- **Require a pull request before merging**: 1 approval, **Require review from Code Owners**, dismiss stale approvals
  when new commits are pushed, require approval of the most recent push, and require conversation resolution.
- **Require status checks to pass**, with the branch up to date: `validate` and `pr-guard` (job names in
  `.github/workflows/validate.yml`). Set the source of both checks to **GitHub Actions**, so another app can't
  report them.
- Bypass list: only the repository admin, and only if needed for emergencies.
- Settings → Actions → General: **Require approval for all outside collaborators** (fork pull request workflows), and
  workflow permissions **Read repository contents**. Don't allow Actions to create or approve pull requests.
- Settings → Code security: turn on **Private vulnerability reporting**, **Secret scanning** and **Push protection**
  where the plan allows.

GitHub Actions also needs working billing or spending limits on the account; until then no job runs.

Once Actions runs, open one test pull request from a second account that edits `.github/workflows/validate.yml` and
confirm it can't merge without your review, then one that only adds a template and confirm `pr-guard` passes.

Optional, later: a guard on `pull_request_target` runs the base branch's copy of the workflow, so a pull request can't
rewrite it. It is safe only while the job keeps a read-only token, uses no secrets and no cache writes, and treats the
pull request checkout strictly as data (which the base scripts already do). It is not used today, because a mistake
in such a job gives fork code a token in the base repository's context.

## 2. A complete package format (item 07)

Today the one-file playbook carries bots, souls, every skill, rooms, paused routines, playbooks and examples, but not
avatar pictures, and `team.komateam.json` carries only members and one room. Depending on which file an importer
reads, a person gets less than the template offers.

Proposal, to agree with the KomaBot importer before building it:

- One distribution file per template (a `komabot: 2` package) that carries everything, including avatars as bounded
  base64 (64 KB each, already the folder limit) with their own SHA-256.
- The team file either goes away or becomes a strict subset that the catalog marks as such, so no reader treats it as
  the full template.
- The catalog keeps one hash per distributed file.

Until then the build fails rather than ship a package without skills, and the docs say pictures aren't carried.

## 3. Catalog limits (item 06)

The limits stay as they are for now: 100 templates, 256,000 bytes for `catalog.json`, 1,000,000 bytes per package,
4 MB and 300 files per folder. At 11 templates the catalog is about 18 KB, roughly 1.6 KB per entry, so 100 entries
fit in about 160 KB.

When the library nears 80 templates (the output check already warns at 80%), choose one of:

- Raise the limits together with the importer, keeping hard caps (for example 500 templates and 1 MB), or
- Split the catalog into pages or per-category files, each with its own size cap and hash, listed from a small index.

Don't remove the caps. They bound what an importer downloads and parses from an untrusted source.

## 4. Cross-repository tests (item 08)

`scripts/check-outputs.mjs` is an independent copy of the rules, not KomaBot's parser. Once KomaBot reads the
`komabot.*` format:

- Add a CI job here that checks out a pinned KomaBot commit and runs its real catalog and package parsers against
  this repository's generated files (every template, plus the fixtures in `scripts/tests/fixtures/`).
- Add the reverse test in KomaBot: a pinned commit of this library must import cleanly, and the malicious fixtures
  must be refused.

## 5. Changes needed in KomaBot (laith-devlm/KomaBot)

Not done here; this repository doesn't change KomaBot. Line numbers are from the read-only copy reviewed on 9
December 2026 (the commit recorded in [KOMA_COMPATIBILITY.md](KOMA_COMPATIBILITY.md)).

1. **Read the new format.** `server/team-library.ts` expects the earlier catalog format name (lines 30, 69 and 114) and
   `shared/package-format.ts` the earlier package names (lines 16 and 700–711). Read `komabot.catalog`, `komabot.team`,
   `komabot: 1`, `.komateam.json` and `runOn: koma` instead (the routine schema at line 365 still lists the old value).
2. **Fetch at a pinned commit and verify hashes.** The catalog URL is fixed to the `main` branch, lowercase
   (`server/team-library.ts` line 7). Resolve `main` to a commit SHA once, fetch the catalog and every file from that
   SHA, check each file against `sha256` before parsing or previewing, and install exactly the bytes that were previewed.
   Keep `redirect: "error"`, the timeouts and the size caps (lines 10–11, 124 and 145).
3. **Enforce tier and revocation.** Show `tier` and `author.github` in the preview. Don't read `featured` from a package
   (`shared/package-format.ts` lines 213 and 442 accept it) or let the catalog's `featured` pass through for community
   entries (`server/team-library.ts` line 95). Fetch `registry/revoked.json` from the same commit, hide revoked releases,
   and warn about installed copies whose hash is revoked. Grant no extra permissions for any tier.
4. **Disabled by default.** Routines are forced paused for file imports (`shared/package-format.ts` lines 748 and 824),
   but the v2 schema still accepts `enabledAfterInstall: true` (line 374). Make imported routines, skills and connections
   (including MCP connections, line 411) arrive disabled until the person reviews and turns each one on, and keep
   imported bots on the strictest approval settings regardless of workspace defaults.
5. **Runtime enforcement.** Treat souls, skills and playbooks as untrusted text at the tool layer: approval for shell,
   filesystem outside the bot's folder, computer control, connected apps, network uploads, and any send, publish, spend
   or delete, regardless of what the instructions say. No automatic credential access or dependency installs.
6. **Private repository access.** Requests send no credentials, so a private library returns 404. Either keep the
   library public once it is ready, or add an optional token from the OS keychain, sent only to `api.github.com` and
   `raw.githubusercontent.com` for this repository.
7. **Repository imports.** The import-from-repository path (`server/team-library.ts` lines 238–272) tries files on
   `main` and `master` with the earlier file names. Update the names, pin to a commit, and apply the same checks.
8. **Failed-import rollback.** If any step of an install fails, remove every bot, skill, routine and connection the
   install created, and test it.

9. **Release ledger and pictures.** Fetch `registry/releases.json` from the same pinned commit and refuse a catalog
   entry whose `slug@version` is missing from it or has other hashes. Check `pictureSha256` before showing an avatar.
   Remember the hash of each installed release, and treat a known version with a new hash as tampering.

## 6. Unresolved risks

- **The pull request guard isn't enforced on GitHub yet** (section 1). A pull request can rewrite the workflow, and a
  direct push to `main` skips every check, until Actions runs and the ruleset is on.
- CI hasn't run on GitHub yet because of the account's billing state, so the workflow is tested only locally
  (`scripts/tests/pr-attacks.test.mjs` runs the guard the way CI does, against real git clones).
- The content scan and the legacy-identifier guard can be worded around; maintainer review is the control.
- `catalog.json` isn't signed. Its integrity rests on fetching it from a pinned commit SHA over HTTPS; anyone with
  push access to `main` can publish a new catalog with new hashes. Signing (for example a detached signature with a
  key outside GitHub) would be the next step if the library goes public at scale.
- The ledger's append-only rule is checked on pull requests only. A maintainer pushing directly to `main` could rewrite
  it; the ruleset's "require a pull request" closes that.
- Maintainers aren't checked for author changes or official-only rules; they are trusted, and their pull requests
  skip the base-script validation step (the `validate` job still runs on their branch).
- Symlink tests skip on systems that can't create symlinks (Windows without developer mode); CI on Linux runs them.
- KomaBot doesn't read this format, verify hashes or honor revocations yet (section 5).
