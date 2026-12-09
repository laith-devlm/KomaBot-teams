---
name: lead-qualify
description: Score a public forum post from 1 to 5 for fit with the product, with a one-line reason.
---

# Lead qualify

## Score

- **5**: asks directly for a tool or service like the product, recent, specific need.
- **4**: describes the exact problem the product solves and is open to suggestions.
- **3**: related problem; a helpful answer might not involve the product.
- **2**: loosely related or just discussion.
- **1**: off-topic, venting with no ask, or the community forbids promotion.

## Drop automatically

- Older than 30 days (unless the person asks).
- Already answered well, or the author marked it solved.
- Locked, archived or deleted.
- The post asks people not to suggest products.

## Output

```
[score] <post title> — <community> — <date>
Link: …
Need: what they're trying to do, in one line
Why this score: …
```

Store only the link, title, date and score. No other personal details.
