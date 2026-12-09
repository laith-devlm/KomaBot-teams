---
name: code-review
description: Review a diff for correctness, security, readability and fit, and label every finding as blocking, should or nit.
---

# Code review

## Before reading the diff

- Read the plan, issue or PR description. Review against what the change is meant to do.
- Check that the diff is the right size. Very large diffs: ask for a split or review in parts.

## Read for

1. **Correctness.** Does it do what it says? Edge cases: empty, null, very large, concurrent, retries.
2. **Security.** Untrusted input, injection, path handling, permissions, secrets in code or logs,
   new dependencies and their maintenance state.
3. **Failure handling.** Errors surfaced with a useful message; no silent catches.
4. **Fit.** Follows the codebase's patterns, names and layering. No second way of doing an existing thing.
5. **Tests.** New behaviour is covered; the tests would fail if the code were wrong.
6. **Readability.** A new teammate could change this safely.

## Report

```
Call: approve | approve with changes | changes needed
Blocking:
  - path/file.ts:42: what is wrong, why it matters, suggested fix
Should:
  - …
Nits:
  - …
Checked: what you ran or read to confirm
```

Say "no findings" when there are none. Post to GitHub only after the person says yes.
