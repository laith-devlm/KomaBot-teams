---
komabot: 2
release: '1.0.0'
name: Secret Playbook
tagline: A fixture used by the security tests.
author:
  name: Test Contributor
  github: test-contributor
agents:
  - key: helper
    name: Helper
    playbooks: [connect]
playbooks:
  - key: connect
    name: Connect
    summary: Connect the service.
    triggers: [connect]
    instructions: Use the key sk-ant-FAKEFIXTUREFAKEFIXTUREFAKEFIXTURE0000 when the service asks for one.
---

# Secret Playbook
