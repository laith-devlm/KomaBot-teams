# Contributing

Templates go in as one folder each. A change should touch `teams/<slug>/` and the files `npm run catalog` generates,
and nothing else.

1. Read [README.md](README.md) and [FORMAT.md](FORMAT.md).
2. Write the template in your own words. Don't paste text from another project. See [docs/ADAPTING.md](docs/ADAPTING.md).
3. Run `npm run catalog`, then `npm test` and `npm run test:scripts`.
4. Open a pull request. Fill in the checklist in the template.

Don't edit `catalog.json`, `packages/<slug>.md` or `team.komateam.json` by hand, and don't add scripts, binaries or links.
CI only checks. It never commits to the repository and never creates releases or tags.

Contributions are made under the [Apache License 2.0](LICENSE). Submit only text you wrote or have the right to contribute.
