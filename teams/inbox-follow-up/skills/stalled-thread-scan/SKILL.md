---
name: stalled-thread-scan
description: 'Find email threads that went quiet: waiting on others, waiting on you, or past a mentioned date, and rank them.'
---

# Stalled thread scan

## Look at

Threads with activity in the window (default: last 30 days) where a real person is on the other side.

## Flag a thread when

- **Waiting on them**: the person sent the last message, asked something or expected a reply, and it has
  been at least N working days (default 4).
- **Waiting on you**: someone else sent the last message with a question or request, and the person hasn't
  answered in 2 working days.
- **Date passed**: the thread mentions a date ("by Friday", "next week") that is now past with no update.

## Skip

Newsletters, receipts, notifications, calendar invites, mailing lists, threads the person marked done,
people on the skip list, and threads already drafted in a previous scan.

## Rank

1. Waiting on you, oldest first.
2. Date passed.
3. Waiting on them, by importance (clients and deals before everything else), then age.

## Output

```
Waiting on you
- <Name> — <Subject> — 3 days — what they asked
Date passed
- …
Waiting on them
- …
```

Read only. Don't mark anything read, move or label it.
