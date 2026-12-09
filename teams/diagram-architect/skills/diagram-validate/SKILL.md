---
name: diagram-validate
description: 'Check a .drawio file before handing it over: valid XML, connected edges, unique ids, no overlaps, traced labels.'
---

# Diagram validate

Run these checks on every file. A small script in the working folder is fine (Python's standard XML
parser is enough).

1. **Parses**: the XML loads without errors.
2. **Base cells**: ids 0 and 1 exist.
3. **Unique ids**: no duplicates.
4. **Edges connect**: every edge has a source and a target that exist and are vertices.
5. **No orphans**: every vertex is connected, inside a container, or is the legend or a title.
6. **No overlaps**: no two shapes' boxes intersect unless one contains the other.
7. **Traced**: every element label appears in the doc-to-model list.
8. **Export** (if the draw.io CLI exists): the export command succeeds.

## Report

```
Validation: pass | fail
- Parses: ok
- Edges connect: 1 problem — edge-x has no target
…
```

Fix and rerun until it passes. If a check can't run, say which and why.
