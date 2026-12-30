# Template format

Version 2 of the folder format. It is a readable source format; the scripts turn it into the generated files listed
at the end. Importer status is in [docs/KOMA_COMPATIBILITY.md](docs/KOMA_COMPATIBILITY.md).

## Folder

```
teams/<slug>/
  team.md | bot.md            required; exactly one
  skills/<name>/SKILL.md      optional, any number
  avatars/<key>.webp|png|jpg  optional, 64 KB each at most
  README.md                   optional; generated when missing
  team.komateam.json          generated
```

- `<slug>`: lowercase letters, digits and `-`, up to 63 characters, starting with a letter or digit.
- `team.md` holds a department of 1–50 bots. `bot.md` holds exactly one bot.
- Nothing else is allowed in the folder: no links, no scripts, no other file types. A folder is at most 4 MB and 300 files.
- Text files are scanned (`scripts/lib/scan.mjs`) for keys and tokens, invisible Unicode, HTML comments, and wording that
  bypasses approvals, hides actions, sends data or credentials out, grants the bot more access, turns routines on, adds
  MCP servers, reads credential files or runs dangerous commands. The scan is an aid for reviewers, not a guarantee:
  a maintainer reads every contribution before it is merged.

## Frontmatter

`team.md` and `bot.md` start with a YAML block between `---` lines. Below it is the body, written for people.

| Field | Required | Notes |
| --- | --- | --- |
| `komabot` | yes | Must be `2`. |
| `name` | yes | One line, up to 100 characters. |
| `tagline` | yes | One line, up to 160 characters. Used as the catalog summary. |
| `summary` | no | Up to 2,000 characters. Defaults to the tagline. |
| `category` | no | Up to 80 characters. Defaults to `Community`. |
| `release` | yes | The template version, `1.2.3` (no leading zeros, not `0.0.0`). Raise it above the previous version whenever anything in the folder changes; a version recorded in `registry/releases.json` can't be reused. |
| `outcomes` | no | 1–12 lines of up to 240 characters. Defaults to the tagline. |
| `setupMinutes` | no | 1–240. Defaults to 5. |
| `author` | yes | Creator's display `name` (up to 100), `github` (GitHub user name) and an optional personal or project website `url` (HTTPS). Community templates need `github`, and it must match the pull request author. Names that claim to be KomaBot are reserved for official templates. |
| `sourceRepository` | no | Repository that contains the template source, as `{ name, url }`. The name is one line (up to 100) and the URL is HTTPS (up to 500) without credentials. Defaults to this repository. |
| `license` | no | Up to 80 characters. Defaults to `Apache-2.0`. |
| `tags` | no | Up to 30 short strings. |
| `featured`, `official`, `verified`, `tier`, `publisher`, `trusted`, `badge`, `creator` | not allowed | These are reserved for the catalog and maintainer registry. |
| `requirements.apps` | no | Up to 30 of `label`, `reason` (up to 240), optional `slug`, optional `optional: true`. |
| `requirements.capabilities` | no | Up to 20 short strings. |
| `team.name`, `team.brief`, `team.leader` | no | The leader is a bot `key`. `brief` is up to 12,000 characters. |
| `agents` | yes | The bots, below. |
| `rooms`, `routines`, `playbooks`, `examples` | no | Below. |

### `agents[]`

| Field | Required | Notes |
| --- | --- | --- |
| `key` | yes | Lowercase letters, digits, `-` and `_`; unique in the template. |
| `name` | yes | One line, up to 100 characters. |
| `title`, `description` | no | Title up to 200 characters on one line; description up to 4,000. |
| `soul` | no | The bot's standing instructions, up to 24,000 bytes. |
| `appearance.color` | no | One of the twelve colors in the README. Picked for you when missing. |
| `appearance.mascotBody` | no | A body id, `cursor` (Koma) by default. An unknown id builds with a warning and shows as Koma. |
| `appearance.mascotExpression` | no | Up to 80 characters. |
| `appearance.avatar` | no | `avatars/<key>.webp`, `.png` or `.jpg`; the file must exist. |
| `skills` | no | Up to 20 names; each needs `skills/<name>/SKILL.md`. |
| `playbooks` | no | Keys of playbooks defined in the template. |

### `rooms[]`

`key`, `name` (up to 100), `members` (bot keys, unique, at least one), optional `bulletin` (up to 12,000 characters) and
optional `defaultResponder`: `{ kind: everyone }`, `{ kind: mentions }` or `{ kind: agent, agent: <key> }`. Without one,
the leader answers, or the first member.

### `routines[]`

`key`, `name` (up to 80), `agent` (bot key), `prompt` (up to 20,000), `schedule`, and optionally `runOn`, `durationMinutes`,
`timeoutMinutes` and `overlap`.

- A routine can't say anything but `enabledAfterInstall: false`. Leave the field out.
- `runOn` is `koma` (default) or `cloud`.
- `durationMinutes` and `timeoutMinutes` are 5–240. `durationMinutes` defaults to 30. `overlap` is `skip` or `queue`.
- `schedule` is one of:
  - `{ type: daily, time: "09:00", weekdays: [1, 3] }`, with weekdays 0–6, 0 being Sunday.
  - `{ type: cron, expression: "0 16 * * 5", timeZone: Asia/Amman }`, five fields and an IANA zone.
  - `{ type: interval, everyMinutes: 30, anchorAt: <ms>, weekdays, window: { start, end }, endsAt }`; 5–1440 minutes.
  - `{ type: once, at: <ms> }`.

### `playbooks[]`

`key`, `name` (up to 100), `summary` (up to 300), `triggers` (1–30 phrases of up to 100), `instructions` (up to 24,000).

### `examples[]`

Up to 12 of `title` (120), `input` (4,000) and `output` (8,000).

## Skills

`skills/<name>/SKILL.md` starts with `---`, then `name` (the folder name), `description` (one line, up to 1,024 characters)
and optionally `license` and `compatibility`, then `---` and the instructions. The file is at most 256 KB. A skill that no
bot lists is an error. A template uses at most 20 skills, and a bot at most 20; the build fails rather than ship a
package without some of them.

## Generated files

`npm run catalog` writes these. Each carries a marker, so the scripts can tell them from files you wrote.

- `packages/<slug>.md`: the one-file playbook (`komabot: 1`). Without a body of your own it gets a standard readable body.
- `teams/<slug>/team.komateam.json`: the team file.
- `teams/<slug>/README.md`: only when you didn't write one.
- `catalog.json`: all templates, sorted by slug. Revoked releases (`registry/revoked.json`) are left out.

A hand-written file with a generated file's name is an error.

## Catalog entries

Each entry in `catalog.json` has, besides the names and paths:

- `version`: the template's `release`.
- `tier`: `official` when `registry/official.json` lists the slug, otherwise `community`. Templates can't set it.
- `featured`: `true` only when `registry/official.json` lists the slug under `featured`.
- `author`: `{ name, github?, url?, githubUrl? }`. The first three fields mirror the packaged author. The build
  derives `githubUrl` from `github`. For official project credits, `github` may identify the maintainer account.
- `creator`: optional individual credit for an official template, with `{ name, github, githubUrl }`. Maintainers
  record evidence-backed credits by slug in `registry/official.json` under `creatorCredits`. For display, use
  `creator` when present and fall back to `author`. See [the original News Radar submission](https://github.com/laith-devlm/KomaBot-teams/pull/3).
- `sourceRepository`: `{ name, url }` from the template or the KomaBot-teams repository by default.
- `publisher`: `"KomaBot Teams"` for templates published in this catalog, including community contributions.
- `sha256`: `{ package, manifest }`, the hex SHA-256 of `packages/<slug>.md` and `teams/<slug>/team.komateam.json`.

The display-only fields `author.githubUrl`, `creator`, `sourceRepository` and `publisher` are optional in
catalog v1. They are outside the playbook, team manifest and release hashes. Desktop trust checks continue to
use the packaged author and the registry's tier, maintainer, release and revocation data.

The catalog doesn't name a commit. A reader fetches the catalog and the files from one pinned commit SHA (not a branch
name) and checks each file against its hash before showing or installing it. The build check fails when a hash doesn't
match a fresh build, and `scripts/check-outputs.mjs` checks the files on disk against the hashes.

## Registry

`registry/` belongs to the maintainers (see `.github/CODEOWNERS`).

- `registry/official.json`: `{ format: komabot.registry, version: 1, maintainers, official, featured }`.
  `maintainers` are GitHub user names the pull request guard treats as maintainers.
- `registry/revoked.json`: `{ format: komabot.revoked, version: 1, revoked: [{ slug, release?, sha256?, reason, date }] }`.
  An entry with `release` revokes that release whatever its bytes; one with only `sha256` revokes any release with that
  package hash; one with neither revokes every release of that slug. See [SECURITY.md](SECURITY.md).
- `registry/releases.json`: `{ format: komabot.releases, version: 1, releases: [{ slug, release, package, manifest }] }`.
  Generated and append-only: every release the build has produced, with the SHA-256 of its package and team file.
