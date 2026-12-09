# KomaBot importer status

**Status: not compatible.** KomaBot's current importer (checked at KomaBot commit `f285cf1`, 6 December 2026) reads an
earlier format with different identifiers. It can't read this library's files as they are, and would need updating
first. Nothing in this repository is tested against it.

## What an importer needs to read

| File | Identifiers |
| --- | --- |
| `catalog.json` | `format: komabot.catalog`, `version: 1` |
| `teams/<slug>/team.komateam.json` | `format: komabot.team`, `version: 1`; a catalog `manifest` path ends in `.komateam.json` |
| `packages/<slug>.md` | frontmatter `komabot: 1` |
| `teams/<slug>/team.md`, `bot.md` | frontmatter `komabot: 2` (the source format; the build reads it) |
| Routines | `runOn` is `koma` or `cloud` |

An importer loads a catalog entry's `package`. Each entry also has `version`, `tier` (`official` or `community`, from
`registry/official.json`), optional `featured`, `author` (`{ name, github }`) and `sha256` (`{ package, manifest }`; avatars with a picture also carry `pictureSha256`,
hex). An importer should fetch at a pinned commit SHA and refuse a file whose hash doesn't match. Extra catalog
fields (`folder`, `kind`, `main`, `license`, `avatars`) are for people and tools.

## Format rules the scripts check

`scripts/check-outputs.mjs` is a second, independent copy of these rules. It doesn't import KomaBot's code or the
other scripts, and it runs against the generated files on every `npm test`. Passing it shows the files follow this
format. It doesn't show that any KomaBot release can import them.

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

## What the importer would need

- **Identifiers:** read the names in the table above.
- **Address:** the current importer fetches `https://raw.githubusercontent.com/laith-devlm/komabot-teams/main/catalog.json`
  (lowercase). The repository is named `KomaBot-teams`.
- **Private repository:** the current importer sends no credentials, so a private repository returns 404 to it.
- **Template folders:** reading `teams/<slug>/` directly would carry avatar pictures, which the playbook leaves out.
- **Integrity, tiers and revocation:** pin a commit, check `sha256`, show `tier`, and honor `registry/revoked.json`.

The full list of KomaBot changes is in [ROADMAP-SECURITY.md](ROADMAP-SECURITY.md).
