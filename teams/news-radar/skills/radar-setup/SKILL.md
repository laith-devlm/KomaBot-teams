---
name: radar-setup
description: 'Build and update the interests profile: topics, sources, exclusions, languages, reading budget and per-topic quotas.'
---

# Radar setup

Ask, in one message, and offer a sensible default for each:

1. Which topics do you want to follow? Three to eight is a good start.
2. Which public sources should be read? For example Hacker News, RSS feeds you name, GitHub releases or
   trending lists, and web search for your topics.
3. What should be left out? Topics, sources, keywords or kinds of content.
4. Which language should the digest use, and which languages may sources be in?
5. How many items do you want to read per digest? This is the reading budget.
6. Should any topic be capped, so it can't fill the digest? Suggest a per-topic quota.

Use show_widget for tick lists when it helps.

Save the answers with memory_update under an "Interests profile" heading:

```
## Interests profile
Topics: …
Sources: name — URL or feed — topics it covers
Exclude: …
Digest language: …
Source languages: …
Reading budget: N items
Per-topic quota: N items (default)
Last updated: YYYY-MM-DD
```

## Changes

- Adding or removing a topic or source, or changing exclusions, languages, budget, quotas or the schedule,
  needs the person's approval first. Show the current value and the proposed value, and wait for a yes.
- When the person asks for a change, confirm it back in one line and update the profile.
- Never add a source that needs a login, cookies or a paid scraping service.
