# KomaBot importer status

**Status: approved for KomaBot 0.2.67, pinned, receipt-only.** The approved activation is SPEC A through D, excluding
D04. Install and the catalog listing use commit `70f52bf7a46e049e5dc4cf7ea3d4b08ecf384362`. A fresh resolution of
the approved GitHub ref `refs/heads/main` is the immutable withdrawal feed, not the install pin. Local checks of that
behavior are not an anonymous or live fetch of this private repository.

Nothing here embeds a credential or a private-access workaround. An anonymous request fails closed while the
repository is private.

## Format identifiers

| File | Identifiers |
| --- | --- |
| `catalog.json` | `format: komabot.catalog`, `version: 1` |
| `teams/<slug>/team.komateam.json` | `format: komabot.team`, `version: 1`; a catalog `manifest` path ends in `.komateam.json` |
| `packages/<slug>.md` | frontmatter `komabot: 1` |
| `teams/<slug>/team.md`, `bot.md` | frontmatter `komabot: 2` (the source format; the build reads it) |
| Routines | `runOn` is `koma` or `cloud` |

The protected install reads `catalog.json`, `registry/official.json`, `registry/revoked.json`,
`registry/releases.json`, and the selected `package` from that pinned commit. It does not install from
`teams/<slug>/` or from a floating `main` URL.

Each catalog entry has `version`, `tier` (`official` or `community`, from `registry/official.json`), optional
`featured`, `author` (`{ name, github }`) and `sha256` (`{ package, manifest }`; avatars with a picture also carry
`pictureSha256`, hex). The approved importer refuses a package whose bytes do not match the catalog hash and the
release ledger. Extra catalog fields (`folder`, `kind`, `main`, `license`, `avatars`) are for people and tools. Picture
bytes are not part of the protected install.

## Format rules the scripts check

`scripts/check-outputs.mjs` is a second, independent copy of these rules. It doesn't import KomaBot's code or the
other scripts, and it runs against the generated files on every `npm test`. Passing it shows the files follow this
format. It does not fetch GitHub, and it is not KomaBot's test suite. KomaBot 0.2.67's local checks are a separate
result from an anonymous or live fetch.

- **Catalog:** at most 256,000 bytes and 100 teams. Slugs match `^[a-z0-9][a-z0-9-]*$`, up to 80 characters, unique.
  `name` (100), `summary` (300), `category` (80), `outcome` (300); `members` is 1–200; `requires.apps` up to 30.
- **Paths:** relative, no `\`, no empty, `.` or `..` parts. `package` is under `packages/` and ends in `.md`;
  `manifest` and `readme` are under `teams/<slug>/`; each skill is under `teams/<slug>/skills/` and ends in `SKILL.md`.
- **Playbook:** a `---` frontmatter block with `komabot: 1`, at most 1,000,000 bytes. The body has the headings
  Activation, Mission, Outcomes, Connections, Team, Chief of Staff and Completion rule.
- **Skills:** at most 20 per playbook and 20 per bot. An entry's instructions start with `---`, and its `name` and
  `description` match the entry. A skill that no bot lists is an error. Names match `^[a-z0-9]+(?:-[a-z0-9]+)*$`.
- **Routines:** `enabledAfterInstall` must be `false`.
- **Appearance:** one of twelve colors, `mascotExpression` up to 80 characters, `mascotBody` up to 40. The default
  body is Koma (`cursor`). Playbooks carry no pictures.
- **Standing instructions (`soul`):** at most 24,000 bytes.
- **Team file:** `komabot.team` version 1 with a `room` (version 2, members only, is also valid). A member has `key`
  (`^[a-z0-9][a-z0-9_-]*$`), `name`, `title`, `description`, optional `soul` and `appearance`. A room's
  `defaultResponder` is `member`, `everyone`, `mentions` or `auto`.

## What KomaBot 0.2.67 does

- **Address.** The library is `https://github.com/laith-devlm/KomaBot-teams`. Install and catalog listing fetch
  `https://raw.githubusercontent.com/laith-devlm/komabot-teams/70f52bf7a46e049e5dc4cf7ea3d4b08ecf384362/` (owner and
  repository lowercased, commit pinned). They do not follow `main`.
- **Verification.** Before a receipt, the package bytes must match the catalog hash and `registry/releases.json`.
  Tier and author are checked against `registry/official.json`. A revoked release is refused. The assurance is
  `unsigned-registry-verified`. `catalog.json` is not signed.
- **Receipt only.** Preview takes a source and a slug and returns a receipt. Confirming without that receipt is
  refused. `GET /api/team-library/teams/<slug>` and a direct GitHub import of this repository stay disabled
  (`community_registry_disabled`), so those paths cannot bypass the pin.
- **Withdrawal feed.** `GET https://api.github.com/repos/laith-devlm/KomaBot-teams/git/ref/heads/main` must return
  `refs/heads/main` pointing at a commit object. `registry/revoked.json` and `registry/releases.json` are then read
  from that commit, not from a branch name. Matching package and manifest hashes are the withdrawal evidence.
- **No credentials.** Requests send no token. There is no keychain token and no embedded secret for this repository.
- **Import defaults.** The receipt sets `routinesEnabledAfterInstall: false`. The install effect for routines is
  `create_paused_routines`. An MCP connection is not configured: the effect is `register_mcp_slots`, a slot with no
  credentials, or the package is refused. Neither default grants a provider.

## What this pin does not establish

- An anonymous or live fetch. This repository is private, so those requests fail closed until an owner changes
  visibility. Local tests are not that evidence.
- A live provider grant, revocation, or Stop. Paused routines and unconfigured MCP slots are import defaults, not
  those live provider actions. Stopping a running provider session has not been verified at this pin.
- D04. The approved activation excludes it. The import defaults above are not D04.
- Pictures. The playbook still omits avatar files. Reading `teams/<slug>/` is not the protected path.
- A ruleset that makes `validate` and `pr-guard` required before merge. The workflow is configured. A direct push
  bypasses pre-merge pull request checks and `pr-guard`; `validate` still runs on a push to `main` and can report
  afterward. See [ROADMAP-SECURITY.md](ROADMAP-SECURITY.md).

What remains proposed, including GitHub settings, is in [ROADMAP-SECURITY.md](ROADMAP-SECURITY.md).
