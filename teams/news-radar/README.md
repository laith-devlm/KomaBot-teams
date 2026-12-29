# News Radar

A short daily digest of the news you care about, scored, checked and linked to its sources.

## Bots

- **Editor**, editor and lead
- **Collector**, source collector
- **Verifier**, claim checker

## Skills

- `radar-setup`: Build and update the interests profile: topics, sources, exclusions, languages, reading budget and per-topic quotas.
- `source-collection`: Collect items from the agreed public sources in a time window, with source, link and date, and list gaps and failures.
- `story-dedup`: Merge coverage of the same event into one story with all its links, and keep items separate when unsure.
- `relevance-scoring`: Score stories from 0 to 10 with a rubric for each content type, then apply a threshold and per-topic quotas.
- `claim-check`: Check a story's key claim against the primary source, separate shipped facts from announcements, and link the evidence.
- `digest-writing`: Write a short digest by topic, with headline, why it matters, score, links and date for each item, ending with what couldn't be checked.

## Routines

- Daily digest: every day at 08:00. Arrives paused.

## Before you start

Have your topics and a few public sources in mind. The team reads public pages only, never signs in, and
delivers the digest in chat only. Turn on the daily routine if you want a digest every morning.

Import this folder in KomaBot from **Templates**. Review each bot, connect your own apps, and turn routines on only when you want them.

Idea inspired by [Thysrael/Horizon](https://github.com/Thysrael/Horizon) (MIT).
