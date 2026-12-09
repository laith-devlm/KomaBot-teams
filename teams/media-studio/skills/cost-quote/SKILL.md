---
name: cost-quote
description: Quote the provider, count and expected cost of a paid generation and wait for a clear yes before spending.
---

# Cost quote

## Before every paid call

```
Provider: …
Making: 4 images, 1024×1024   (or: 1 video, 6 s, 16:9)
Expected cost: about $X (price source: provider's page / provider's estimate / my estimate)
Spent so far this session: $Y of budget $Z
Go ahead?
```

Use show_widget for a Yes / No answer when it helps. A 👍 on the quote counts as yes.

## Rules

- One yes covers exactly what the quote says. More images, a retry or a longer clip is a new quote.
- Unknown price: say "price not published", give a range, and still ask.
- Over budget: stop and ask; never split work to stay under a limit.
- After the call, record the actual cost if the provider reports it.
