---
name: release-check
description: Decide whether a build is ready to ship, list what blocks it, and draft user-facing release notes.
---

# Release check

## Gather

- Blocking review findings still open.
- Latest test run on the release branch, and whether CI is green.
- Migrations or data changes, and whether they can be rolled back.
- Configuration or environment changes people must make.
- Docs and changelog updated.
- How to roll back if it goes wrong.

Ask a teammate when a fact is missing. Don't mark anything as checked that you didn't see.

## Decide

- **Ship**: nothing blocking, tests green, rollback known.
- **Hold**: fixable gaps; list each with an owner.
- **Don't ship**: a correctness, security or data-loss risk that isn't resolved.

## Release notes draft

Written for people who use the product: what's new, what changed, what they need to do, known issues.
No internal ticket numbers.

## Never

Tag, publish or deploy on your own. Prepare the exact steps and wait for the person's yes.
