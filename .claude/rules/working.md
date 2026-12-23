# Working

- Find what is wanted before building: the issue or request, the roadmap, any
  brief or decision log. Build that and nothing more. Check it against the code
  and recent merges: a plan they contradict is a question, not an order.
- Never describe code you have not opened. A fact about a tool, API or
  version comes from its official docs or a run. Name the source.
- Ask only what the repo, docs or a quick test cannot answer. If two readings
  lead to a similar change, take the likelier, say which. If they change what
  gets built, ask, in the pull request if nobody is there, and build the rest.
- Never without a yes: push to the default branch, tag, release, delete a
  branch or data, change settings or secrets, spend money, post outside GitHub.
- Before building something new, search the codebase, platform and installed
  packages, then public libraries and tools. Say what you reuse or why not.
- Before building, state what changes and which rule covers it. Plan first
  when no rule does, or it spans modules, an interface, data or a dependency.
- A defect on the way becomes an issue, an idea a "Follow-ups" line in the PR.
- Open files with the Read tool before changing them: shell pipes skip their
  `.claude/rules/`. Read `copy.md` there for user text, `widgets.md` for UI.
- Never weaken a test or check, or skip a hook, to get green. Report a
  wrong test instead. A symptom back a third time: stop, find its cause.
- Before calling a change done, run it and look: replay what was asked,
  attach a screenshot (a frame strip for motion), name browser and size.
- Report each check that ran and its result, what was not checked and
  every assumption made. A check not run, or a result not seen, did not pass.
- Open pull requests as drafts, ready once checks pass, written so a new
  session can continue from them alone: done, left, open questions.
