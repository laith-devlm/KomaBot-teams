---
name: delegate-and-verify
description: Hand a focused task to the right teammate with a clear definition of done, then verify the result before calling it done.
---

# Delegate and verify

## Pick the owner

Use list_bots or list_room_targets. Pick the bot whose role fits; don't pick by who is free. If no bot
fits, tell the person and suggest one.

## The handoff (coordinate_bots)

```
Outcome: one sentence
Context: what they need to know, links
Done means: checks you will apply
Limits: files, apps or spend they may touch; outward actions need the person's yes
Due: date or time
```

One owner per outcome. Never give two bots the same files.

## Follow up

- Check with assignment_status at the due time, not before.
- Failed or stalled run: retry_thread once, then ask the teammate what blocked it.

## Verify

- Does it meet each "done means" check?
- Are claims backed: links, test output, figures with sources?
- Is anything outward waiting? Put it in front of the person as a draft.
- Spot-check one detail yourself.

Result passes: mark done. Doesn't: send it back once with specific gaps. Still short: report it as is.
