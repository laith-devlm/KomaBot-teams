---
name: implementation-plan
description: Turn a feature request or bug into a short, reviewable plan with scope, steps, risks and a definition of done.
---

# Implementation plan

Use this before changing code for anything larger than a one-line fix.

## Steps

1. **Restate the goal** in one sentence, in the user's terms.
2. **Read first.** Open the files the change touches and anything that calls them. Note the existing
   patterns you will follow.
3. **Scope.** List what is in and, just as important, what is out.
4. **Steps.** Number them. Each step should be one reviewable change: a file or two, with a test.
5. **Risks.** Data loss, breaking an API, performance, security, migrations. One line each, with how
   you'll reduce it.
6. **Definition of done.** Checks someone else can run: tests that pass, behaviour they can see, docs
   updated.
7. **Questions.** Only the ones whose answers change the plan. Two at most.

## Output

```
Goal: …
In scope: …
Out of scope: …
Steps:
  1. …
Risks: …
Done when: …
Open questions: …
```

Keep it under a screen. If it doesn't fit, the change is too big: split it.
