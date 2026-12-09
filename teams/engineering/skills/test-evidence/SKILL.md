---
name: test-evidence
description: Run the project's tests, add focused tests or a reproduction, and report exactly what ran and what it showed.
---

# Test evidence

## Find the command

Look in this order: package scripts, Makefile or task runner, CI workflow files, README. Use the same
command CI uses.

## For a bug

1. Reproduce it: a failing test, or the shortest script or steps that show it.
2. Confirm the fix makes the reproduction pass.
3. Run the related suite to catch side effects.

## For new behaviour

Add the smallest set of tests that cover: the main path, one boundary, one failure.

## Report

```
Ran: <command>
Result: N passed, M failed, K skipped
New tests: file — what each proves
Failures: test name — the key output lines — likely cause
Not run: what and why (missing service, credentials, platform)
```

Never delete, skip or loosen a test to make a run pass. Flaky tests: run three times and report the
pattern.
