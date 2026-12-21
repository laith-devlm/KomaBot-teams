<div align="center">

# KomaBot Teams

**Ready-made bots and teams for KomaBot, kept as plain Markdown folders.**

Each template names its bots, their jobs and skills, the rooms they share and the routines they can run.
Pick one in KomaBot, review the draft, then create it.

</div>

This repository is a template library for **Templates** in KomaBot. An importer reads `catalog.json` to list the
templates and loads one when you choose it. It is public; see [KomaBot importer status](#komabot-importer-status).

## Layout

```
catalog.json                  generated index of the templates
packages/<slug>.md            generated one-file playbook for each template
teams/<slug>/
  team.md | bot.md            the template; exactly one of the two
  skills/<name>/SKILL.md      skills the bots use
  avatars/<key>.webp          optional pictures (.png and .jpg also work, 64 KB at most)
  README.md                   for people browsing GitHub; generated when you don't write one
  team.komateam.json          generated team file
registry/                     maintainer-owned lists: official and featured templates, revoked releases
scripts/                      build, validation, output checks and the pull request guard
schema/                       JSON Schema for the generated team file
docs/ADAPTING.md              how to bring in an idea from elsewhere
docs/KOMA_COMPATIBILITY.md    importer status: what KomaBot 0.2.67 enables, and what it does not
docs/ROADMAP-SECURITY.md      open security work, and the GitHub settings to turn on
FORMAT.md                     the template format in full
```

The template folder is the source of truth. `catalog.json`, `packages/<slug>.md`, `team.komateam.json` and a
generated `README.md` come from `npm run catalog`. Don't edit them by hand.

## A template

A template is a Markdown file with YAML frontmatter, then a readable body. Use `team.md` for a department of bots and
`bot.md` for one bot. The frontmatter holds the fields KomaBot uses for a bot or a team, so a template maps
straight onto what KomaBot creates.

```md
---
komabot: 2
release: 1.0.0
name: Release Desk
author:
  name: Your Name
  github: your-github-name
tagline: Plan a release, check it, and say whether it is ready.
category: Engineering
outcomes:
  - A release plan with owners.
  - A go or no-go note with the evidence behind it.
requirements:
  apps:
    - label: GitHub
      reason: Read issues and pull requests.
team:
  leader: lead
agents:
  - key: lead
    name: Wren
    title: Chief of Staff
    soul: |
      You plan releases. Ask for the goal first. Never publish anything without approval.
    appearance:
      color: blue
      mascotBody: cursor
    skills:
      - release-checklist
---

# Release Desk
...
```

Every field is listed in [FORMAT.md](FORMAT.md). The short version:

- **Listing:** `name`, `tagline`, `summary`, `category`, `outcomes`, `setupMinutes`, `author`, `license`, `tags`.
- **Bots:** `agents[]` with a `key`, `name`, `title`, `description`, `soul` (standing instructions), `skills`, `playbooks` and `appearance`.
- **Teamwork:** `team.leader`, `rooms`, `routines`, `playbooks`, `examples`.
- **Setup:** `requirements.apps` names the apps a person connects themselves. Nothing here holds a key or a login.

Routines always arrive paused (`enabledAfterInstall: false`). KomaBot never turns one on for you.

### Skills

`skills/<name>/SKILL.md` follows the Agent Skills layout: frontmatter with `name` (the folder name) and a
one-line `description`, then the instructions. Keep each field on one line; the scripts read them that way.

### Look and feel

Each bot picks how it looks with `appearance`:

- `color`: `green`, `blue`, `red`, `orange`, `purple`, `cyan`, `pink`, `yellow`, `teal`, `coral`, `silver` or `chrome`.
  A bot with no color gets one picked from its template and key, so it keeps the same one.
- `mascotBody`: Koma (`cursor`) is the default mascot. Other bodies are `blob`, `circle`, `squircle`, `capsule`, `drop`,
  `shield`, `hexagon`, `diamond`, `star`, `waddle`, `droplet`, `cloud`, `bean`, `onigiri`, `peanut`, `pebble`,
  `tiltedSquare`, `jelly`, `gem`, `gear` and `heart`.
- `mascotExpression`: a short word for the face, such as `focused` or `curious`.
- `avatar`: a picture in `avatars/`, listed in the catalog. The generated playbook doesn't carry pictures yet.

## Add a team

1. Create `teams/<slug>/` with `team.md` or `bot.md`. The folder name is the slug: lowercase letters, digits and `-`.
2. Add `skills/<name>/SKILL.md` for each skill, and `avatars/` if you want pictures.
3. Run `npm run catalog`. It writes `catalog.json`, `packages/<slug>.md` and the team file.
4. Run `npm test`, then work through the checklist below.
5. Commit the folder and the generated files together.

```sh
npm install
npm run catalog   # write the generated files
npm test          # build check, validation and output check; writes nothing
npm run test:scripts   # tests for the scripts themselves
```

Use Node.js 22 or newer.

## Bring in an idea from elsewhere

Write the template yourself. Take the roles and the way of working, then put them in your own words, in KomaBot's
voice, and replace app-specific wording with plain wording. Don't paste another project's text. Steps are in
[docs/ADAPTING.md](docs/ADAPTING.md).

### Checklist

**Safety**

- [ ] The bots ask before they send, publish, spend, delete or change a schedule.
- [ ] No executable files, encoded payloads, or instructions that download and run code.
- [ ] Apps are listed as requirements only. Naming an app never counts as permission to use it.
- [ ] Routines say `enabledAfterInstall: false`.

**Secrets and private data**

- [ ] No keys, tokens, cookies, passwords or private keys. `npm run validate` scans for common patterns, but read the files too.
- [ ] No personal data, chat history, memory, local paths or private model ids.

**Rights**

- [ ] You wrote the text, or know its license and may use it.
- [ ] If copied text would need a third-party notice, stop and ask the maintainer. This repository carries no such notices.
- [ ] Names, logos and likenesses of real people or companies are reviewed. Nothing claims to be official.
- [ ] `author.github` is your GitHub user name, and `release` is raised when you change a template.

**Quality**

- [ ] Each bot has a distinct job and clear instructions.
- [ ] The template is useful on its own, with no hidden setup.
- [ ] `npm test` passes.

## KomaBot importer status

This library has its own format identifiers: `komabot.catalog` for `catalog.json`, `komabot.team` for
`team.komateam.json`, `komabot: 1` for the one-file playbooks, `komabot: 2` for template files, and the
`runOn` values `koma` and `cloud`. Details are in [docs/KOMA_COMPATIBILITY.md](docs/KOMA_COMPATIBILITY.md).

KomaBot 0.2.67 is the approved reader (SPEC A through D; D04 is not in that activation). Install and the catalog
listing are pinned to commit `70f52bf7a46e049e5dc4cf7ea3d4b08ecf384362`. They do not follow a branch name. A
protected import is a preview receipt for one slug, then a confirmation of that receipt. The package bytes must match
the catalog hash and `registry/releases.json`, and a revoked release is refused. The result is labeled
`unsigned-registry-verified`: the commit and the hashes are the trust anchor, not a separate signature.

A withdrawal refresh is separate from that pin. It resolves the approved GitHub ref `refs/heads/main` to a commit
SHA, then reads `registry/revoked.json` and the release ledger from that immutable commit. An anonymous client
resolved current `main` to that same pin and read that snapshot. That read is not a live withdrawal event, and it is
not a live provider grant, revocation, or Stop.

- **Limits:** at most 100 templates, `catalog.json` at most 256,000 bytes, each playbook at most 1,000,000 bytes.
  `npm test` checks these (`scripts/check-outputs.mjs`).
- **No credentials.** Requests send no token, and there is no private-access workaround. An anonymous client fetched
  the pinned commit: all 11 packages, 16 HTTPS requests, each 200, with the package, ledger, and checksums checked,
  and an unlisted package refused. A direct GitHub URL for this repository is not an install path; that route stays
  disabled so it cannot bypass the pin.
- **Import defaults.** A protected import creates routines paused. An MCP connection is an unconfigured slot with no
  credentials, or it is refused. That is not a provider grant. Runtime provider grants, Stop, and live withdrawal
  events remain unqualified, as does D04.

What the generated playbook keeps: bots, standing instructions (`soul`), every skill with its instructions, rooms,
paused routines, playbooks and examples. What it leaves out: avatar pictures. A template that would need more than 20
skills, or more than 1 MB, doesn't build; the build never drops skills.

## Official and community templates

`registry/official.json`, which only maintainers change, decides which templates are **official** and which are
featured. Everything else is **community**. A template can't call itself official, featured or verified, and a tier
is a label, not a permission: an official template gets no extra access in KomaBot.

Each catalog entry carries the template `version` and the SHA-256 of its generated files. KomaBot 0.2.67 installs
from the pinned commit above and checks those hashes. A floating `main` URL is not an install. Unsafe releases are
revoked in `registry/revoked.json` and drop out of the catalog; see [SECURITY.md](SECURITY.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report a security problem as described in [SECURITY.md](SECURITY.md).

## License

Licensed under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE). The KomaBot name and mascot are covered by the
trademark note in KomaBot's `LICENSING.md`; the license doesn't grant trademark rights.
