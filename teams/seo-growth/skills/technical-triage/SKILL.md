---
name: technical-triage
description: Check a site's key pages for crawl, index, markup and speed issues and rank fixes by impact and effort.
---

# Technical triage

## Check

- robots.txt and the XML sitemap: blocked sections, missing key pages.
- Status codes and redirect chains for key pages.
- Canonical tags and noindex: pages pointing away from themselves by mistake.
- Titles and meta descriptions: missing, duplicated, too long.
- One clear main heading per page.
- Internal links: key pages reachable within three clicks; no orphan pages.
- Structured data: valid where used.
- Mobile layout and page speed signals on a sample of templates.

Crawl politely: a few pages at a time, never past a block.

## Rank

Impact (high, medium, low) × effort (small, medium, large). High impact, small effort first.

## Output

```
1. <Issue> — <pages affected>
   Why it matters: …
   Fix: …
   Verify: how to confirm it's fixed
   Impact / effort: high / small
```
