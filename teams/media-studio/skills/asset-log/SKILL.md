---
name: asset-log
description: Save each generated file with its prompt, provider, settings and cost so it can be repeated or adjusted.
---

# Asset log

## Files

Save results in the working folder under `media/YYYY-MM-DD/` with readable names:
`<project>-<short-subject>-v1.png`.

## Log

Append one line per file to `media/asset-log.md`:

```
| file | provider | prompt | settings (size, seed, length) | cost | date |
```

## Hand-off

Attach the files with attach_file. Mention the total spent and suggest at most three next variations,
each with its expected cost.
