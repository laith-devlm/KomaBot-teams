---
name: decision-record
description: Write a one-page decision record for a choice that will be hard to undo, such as a data model, dependency or public API.
---

# Decision record

Write one when a choice would be expensive to reverse. Short beats complete.

## Template

```
# <Decision title>
Date: YYYY-MM-DD
Status: proposed | accepted | replaced by <title>

## Situation
What forces the decision, in three to five sentences.

## Options
- Option A: what it is, what it costs, what it makes easier or harder.
- Option B: …
- Do nothing: always list it.

## Decision
The option chosen and the main reason.

## Consequences
What we accept by choosing it. What would make us revisit it.
```

## Rules

- Show the record to the person before work starts; their yes moves it to accepted.
- Save accepted decisions with propose_team_memory so teammates find them later.
- Never edit an accepted record to change history; write a new one that replaces it.
