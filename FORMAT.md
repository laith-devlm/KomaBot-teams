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
- Text files can't contain invisible Unicode characters, keys or tokens, or a download piped into a shell.

## Frontmatter

`team.md` and `bot.md` start with a YAML block between `---` lines. Below it is the body, written for people.

| Field | Required | Notes |
| --- | --- | --- |
| `komabot` | yes | Must be `2`. |
| `name` | yes | One line, up to 100 characters. |
| `tagline` | yes | One line, up to 160 characters. Used as the catalog summary. |
| `summary` | no | Up to 2,000 characters. Defaults to the tagline. |
| `category` | no | Up to 80 characters. Defaults to `Community`. |
| `release` | no | `1.2.3`. Defaults to `1.0.0`. |
| `outcomes` | no | 1–12 lines of up to 240 characters. Defaults to the tagline. |
| `setupMinutes` | no | 1–240. Defaults to 5. |
| `author` | no | `name` (up to 100) and an optional `https` `url`. Defaults to `KomaBot Teams`. |
| `license` | no | Up to 80 characters. Defaults to `Apache-2.0`. |
| `tags` | no | Up to 30 short strings. |
| `featured` | no | `true` or `false`. |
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
bot lists is skipped, with a warning.

## Generated files

`npm run catalog` writes these. Each carries a marker, so the scripts can tell them from files you wrote.

- `packages/<slug>.md`: the one-file playbook (`komabot: 1`). Without a body of your own it gets a standard readable body.
- `teams/<slug>/team.komateam.json`: the team file.
- `teams/<slug>/README.md`: only when you didn't write one.
- `catalog.json`: all templates, sorted by slug.

A hand-written file with a generated file's name is an error.
