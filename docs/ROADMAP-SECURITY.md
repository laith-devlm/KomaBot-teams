# Security roadmap

What this repository enforces today is in [SECURITY.md](../SECURITY.md) and [CONTRIBUTING.md](../CONTRIBUTING.md). This
page lists what is still open: format work, and the KomaBot 0.2.67 behavior that is enabled versus what is still only
proposed. The required GitHub checks are on. The importer boundary is in
[KOMA_COMPATIBILITY.md](KOMA_COMPATIBILITY.md).

## 1. GitHub settings that bind `main`

**Status: on.** `.github/workflows/validate.yml` runs `validate` on pull requests and on pushes to `main`, and
`pr-guard` on pull requests. The token is read-only (`contents: read`). The checks ruleset requires those jobs and a
pull request, blocks force pushes and deletions, and has an empty bypass list. A direct push is not a merge path.
`validate` remains configured for a push to `main` and can report afterward; it does not replace the pre-merge checks.
Required `validate` and `pr-guard` have passed on the publication pull request.

Why the settings matter: on `pull_request`, GitHub runs the pull request's own copy of
`.github/workflows/validate.yml`. A pull request can rewrite the `pr-guard` job to always pass, delete it, or add a
workflow of its own. The scope check flags any change under `.github/` by a non-maintainer, but a rewritten workflow
simply doesn't run it. A green workflow is not enough for an outside submission, because a separate ruleset requires
a Code Owner review. `.github/CODEOWNERS` names the reviewer; the file alone does not enforce that review. The checks
ruleset requires `validate` and `pr-guard`. The review ruleset's GitHub exception is an account exception for the sole
owner. Repository policy limits it to the owner's own pull requests, and it does not skip the checks. The maintainer
still reads every change to `.github/`, `scripts/`, `registry/` and package files before approving their own pull
request.

The active rulesets are the requirements below. `.github/CODEOWNERS` is unchanged. Settings → Rules → Rulesets:

- Target: the default branch (`main`). Enforcement: Active.
- **Restrict deletions** and **Block force pushes**.
- **Require a pull request before merging.** Outside submissions need a Code Owner review from the separate review
  ruleset. `.github/CODEOWNERS` names the reviewer; the file alone does not enforce it. The GitHub exception on that
  ruleset is an account exception for the sole owner. Repository policy limits its use to the owner's own pull
  requests, so a solo maintainer can submit those without a second reviewer. That exception does not bypass
  `validate` or `pr-guard`.
- **Require status checks to pass**, with the branch up to date: `validate` and `pr-guard` (job names in
  `.github/workflows/validate.yml`). Their source is **GitHub Actions**, so another app can't report them.
- Bypass list for those checks: empty.
- Settings → Actions → General: **Require approval for all outside collaborators** is on for fork pull request
  workflows. Workflow permissions stay **Read repository contents**. Actions cannot create or approve pull requests.
- Settings → Code security: **Private vulnerability reporting**, **Secret scanning**, and **Push protection** are on.

Optional, later: a guard on `pull_request_target` runs the base branch's copy of the workflow, so a pull request can't
rewrite it. It is safe only while the job keeps a read-only token, uses no secrets and no cache writes, and treats the
pull request checkout strictly as data (which the base scripts already do). It is not used today, because a mistake
in such a job gives fork code a token in the base repository's context.

## 2. A complete package format (item 07)

The approved importer reads the current one-file playbook from the pinned commit. That playbook carries bots, souls,
every skill, rooms, paused routines, playbooks and examples, but not avatar pictures, and `team.komateam.json` carries
only members and one room. A protected install does not read the template folder, so a person does not get the pictures.

A fuller package is still a proposal, not part of the 0.2.67 pin:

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

`scripts/check-outputs.mjs` is an independent copy of the rules, not KomaBot's parser. KomaBot 0.2.67 has its own
local checks for the pinned commit and for synthetic registry fixtures. Those checks do not fetch GitHub, and this
repository's workflow does not check out KomaBot. A local fixture pass is not the anonymous fetch.

An anonymous client has fetched this public repository at the approved pin. That fetch is recorded in
[KOMA_COMPATIBILITY.md](KOMA_COMPATIBILITY.md). It refused an unlisted package. It did not run the malicious fixtures.

Still open:

- A CI job here that checks out a pinned KomaBot commit and runs its catalog and package parsers against this
  repository's generated files (every template, plus the fixtures in `scripts/tests/fixtures/`).
- Refusal of those malicious fixtures by that cross-repository job.

## 5. KomaBot 0.2.67: enabled, and still proposed

KomaBot 0.2.67, install pin `70f52bf7a46e049e5dc4cf7ea3d4b08ecf384362`, is the owner-approved activation of SPEC A
through D, excluding D04. This repository does not change KomaBot. The notes below are that activation's boundary,
not a second importer. Detail is in [KOMA_COMPATIBILITY.md](KOMA_COMPATIBILITY.md).

Enabled in that build. The pinned fetch was also made anonymously, with no token. Runtime provider grants, Stop, and
live withdrawal events were not part of that fetch:

1. **Pinned catalog and verified package.** Install and catalog listing use the pin above. The playbook hash must
   match the catalog and `registry/releases.json`. Tier, author, and revocation are part of that check. The label is
   `unsigned-registry-verified`. Size caps stay (100 templates, 256,000 bytes for the catalog, 1,000,000 bytes for a
   playbook). Redirects are errors. No token is sent.
2. **Receipt-only protected import.** Preview and confirm are bound to a receipt. An unreviewed team URL and a direct
   GitHub import of this repository stay disabled, so they are not a bypass and not a private-access workaround.
3. **Immutable withdrawal feed.** Refresh resolves `refs/heads/main` through
   `https://api.github.com/repos/laith-devlm/KomaBot-teams/git/ref/heads/main` to a commit SHA, then reads
   `registry/revoked.json` and `registry/releases.json` from that commit. The install pin does not move when `main`
   moves.
4. **Paused routines and unconfigured MCP slots.** A protected import receipt sets `routinesEnabledAfterInstall` to
   false and installs routines as `create_paused_routines`. An MCP connection is `register_mcp_slots`: a slot with no
   credentials, not a configured server. A registry package that proposes a connection is refused instead. These are
   import defaults. They are not a live provider grant, revocation, or Stop, and they are not D04.

Not established at this pin:

- A live provider grant, revocation, Stop, or a live withdrawal event. The anonymous snapshot read is not one of
  those. Do not add an embedded token. The public fetch sends none.
- D04.
- A signed catalog. The commit and the hashes remain the trust anchor.
- Avatar bytes. `pictureSha256` is recorded here; the protected install does not fetch or show those files.
- Installing this library through a generic GitHub URL. That path is a different, untrusted file import, and this
  library's own URL stays blocked on it.

Still proposed, and not part of the approved activation:

- A product preview that shows `tier` and `author.github` as a reviewed UI promise beyond the registry check. Grant
  no extra permissions for any tier. Do not read `featured` from a package or treat a community entry's `featured`
  flag as maintainer approval.
- Turning a paused routine or an unconfigured MCP slot on after install, and every later runtime approval default.
  The import default above is not that later grant.
- Tool-layer enforcement of untrusted soul, skill, and playbook text: approval for shell, filesystem outside the
  bot's folder, computer control, connected apps, network uploads, and any send, publish, spend, or delete. No
  automatic credential access or dependency installs.

## 6. Unresolved risks

- **A pull request still runs its own workflow copy** (section 1). A green workflow is not enough for an outside
  submission: the separate review ruleset requires a Code Owner review. `.github/CODEOWNERS` names the reviewer; the
  file alone does not enforce it. The review ruleset's GitHub exception is an account exception for the sole owner.
  Repository policy limits it to the owner's own pull requests, and it does not skip `validate` or `pr-guard`. A
  direct push or force push is blocked. `validate` remains configured for a push to `main` and is not a substitute
  for those pre-merge checks.
- The same guard is also run locally (`scripts/tests/pr-attacks.test.mjs` runs it the way CI does, against real git
  clones).
- The content scan and the legacy-identifier guard can be worded around; maintainer review is the control.
- `catalog.json` isn't signed. Its integrity rests on fetching it from a pinned commit SHA over HTTPS; anyone with
  push access to `main` can publish a new catalog with new hashes. Signing (for example a detached signature with a
  key outside GitHub) would be the next step if the library is used at scale.
- The ledger's append-only rule is checked on pull requests. The ruleset requires a pull request and blocks a force
  push, so a direct rewrite of `main` is not an open path.
- Maintainers aren't checked for author changes or official-only rules; they are trusted, and their pull requests
  skip the base-script validation step (the `validate` job still runs on their branch).
- Symlink tests skip on systems that can't create symlinks (Windows without developer mode); CI on Linux runs them.
- KomaBot 0.2.67 reads this format, verifies the package and the release ledger, and honors revocation as a pinned
  install check plus the immutable withdrawal snapshot at the current `main` pin (section 5). That is not a runtime
  provider grant, revocation, Stop, or a live withdrawal event.
