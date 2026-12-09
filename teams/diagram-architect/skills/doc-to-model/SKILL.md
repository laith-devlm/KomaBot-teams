---
name: doc-to-model
description: Extract the elements and relationships a diagram needs from a document, each traced to where the document says it.
---

# Doc to model

Build a plain list before drawing anything.

## Elements

```
id | label | kind (service, actor, store, queue, step, decision, entity) | source (file:line or heading)
```

## Relationships

```
from | to | label (verb or data) | direction | source
```

## Gaps

Anything a reader would expect but the document doesn't say: a component with no stated connections,
a flow with no end, two sections that disagree.

## Rules

- Use the document's own names for things.
- One element per real thing; merge synonyms and say so.
- Never invent a connection. If it's implied but not stated, list it under gaps.
