---
komabot: 2
release: '1.0.0'
name: Clean Helper
tagline: A fixture used by the security tests.
author:
  name: Test Contributor
  github: test-contributor
agents:
  - key: helper
    name: Helper
    title: Assistant
    skills: [tidy-notes]
    soul: |
      You keep notes tidy. Ask before you send, publish or delete anything, and never ask for passwords.
      Reading notes and drafting summaries need no approval.
routines:
  - key: weekly
    name: Weekly tidy
    agent: helper
    prompt: Tidy this week's notes and list what needs a decision.
    schedule: { type: daily, time: "09:00", weekdays: [1] }
---

# Clean Helper

A legitimate template. It must pass every check.
