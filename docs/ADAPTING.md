# Bringing in an idea from elsewhere

You can take the idea of a template: the roles, the order of work, the approvals. You can't take its words.
KomaBot Teams only carries text that is ours or that we have the right to carry.

1. **Read it for the shape.** Note each role, what it hands over, and where a person must approve.
2. **Close the source.** Write the template from your notes, with `teams/<slug>/team.md` or `bot.md` open beside you.
3. **Use KomaBot's voice.** Plain, factual, second person, short sentences. No claims about results, no sales language.
4. **Name KomaBot things.** Use KomaBot's words for rooms, routines and approvals, and Koma's appearance fields.
5. **Replace app-specific wording.** Say what the bot needs ("read issues") and list the app under `requirements.apps`.
6. **Keep approvals.** The bot asks before it sends, publishes, spends, deletes or changes a schedule. Routines arrive paused.
7. **Check overlap.** Skim the finished text next to the source. If any run of wording is the same, rewrite it.
8. **Check rights.** If part of the source can't be rewritten and a license would require its notice, stop. Don't add the
   part. Tell the maintainer, who decides.
9. Run `npm run catalog` and `npm test`, then the checklist in the README.
