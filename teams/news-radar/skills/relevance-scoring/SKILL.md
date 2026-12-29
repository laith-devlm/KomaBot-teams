---
name: relevance-scoring
description: Score stories from 0 to 10 with a rubric for each content type, then apply a threshold and per-topic quotas.
---

# Relevance scoring

## Content types

Give each story one type, then score it with that type's rubric.

| Type | Score higher when | Score lower when |
|---|---|---|
| News | It changes something for people who follow the topic, comes from a reliable source, and is new. | It repeats old news, is speculation, or is a minor update. |
| Release | It ships something usable now, with release notes or a changelog. | It is a patch with no effect on users, or only a roadmap promise. |
| Research or paper | The result is clear, the method is described, and it matters for the topic. | It is a preprint with big claims and little support, or unrelated. |
| Opinion or blog | The argument is original, specific and backed by examples or data. | It restates common views or is mostly promotion. |

## Score

- 0–10, where 7 or more is worth reading, 4–6 is maybe, and below 4 is left out.
- Relevance to the person's topics counts most. Then novelty, then how well supported it is.
- Write one line explaining each score.

## Threshold and quotas

1. Drop stories below the threshold (default 6, unless the person set another).
2. Sort the rest by score.
3. Apply the per-topic quota from the interests profile, so one topic doesn't fill the digest.
4. Stop at the reading budget.
5. If a quota leaves room, fill it with the next best stories from other topics.

## Expensive steps

Only stories that survive the threshold and quotas go to Verifier for claim checking or get a full read.
