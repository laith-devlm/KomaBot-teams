---
name: drawio-authoring
description: Write a valid, editable .drawio (mxGraph XML) file with real shapes, connectors, layout and a legend.
---

# draw.io authoring

## File shape

A .drawio file is XML: `<mxfile>` → `<diagram name="…">` → `<mxGraphModel>` → `<root>` with the two
required base cells (`id="0"` and `id="1" parent="0"`), then one `<mxCell>` per shape and connector.

- Shapes: `vertex="1"`, `parent="1"`, a `style` and an `<mxGeometry x y width height as="geometry"/>`.
- Connectors: `edge="1"`, `source` and `target` set to shape ids, `<mxGeometry relative="1" as="geometry"/>`.
- Ids are unique and readable (`svc-api`, `edge-api-db`).

Write the XML uncompressed so it can be reviewed and diffed.

## Layout

- Flow left to right or top to bottom; keep one direction.
- A grid: align shapes to multiples of 10, at least 40 px apart.
- Group related shapes in a labelled container (a boundary, a team, a network zone).
- Orthogonal connectors (`edgeStyle=orthogonalEdgeStyle`), labels on edges short.

## Style

- One colour per kind of element, explained in a small legend.
- Readable font size (12 or more).
- Mark unconfirmed elements with a dashed border and "(unconfirmed)".

## Pages

One question per page. A second audience gets a second page, not a busier diagram.
