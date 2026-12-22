# A sub-agent's actions stay out of the main chat

**Type:** bug fix
**Touches:** `webview/index.js`
**Guard marker:** `/* AGENTROWS */`

After a compaction and a reload, an agent resumed with SendMessage showed its
own actions ("Thinking", a Read card, a handback card) in the main chat, as if
the main chat had done them.

## The cause, proven

Every row an agent sends carries `parent_tool_use_id`, the id of the call that
started it. The panel hides the row when it finds an agent with that id
working in the background, with its card in the loaded conversation. Recorded
in the lab (2.1.355), launch, `/compact`, reload, resume:

- the CLI's `task_started` for the resume carries the **SendMessage** call's id;
- the agent's rows still carry the **original launch** id;
- the launch card is before the compaction, so it is not loaded, and the list
  of agents, rebuilt from the loaded cards, does not have it.

The row then matches no agent and no call, and the panel's answer to "whose is
it" falls through to "the main chat's".

## The fix

The app's check runs first and is unchanged. Only when it says "not an
agent's", `js/agentRow.js` looks again:

| The row's parent id | The row |
|---|---|
| No agent and no loaded call has it | hidden |
| A background agent, its latest call not loaded or itself hidden | hidden |
| Loaded, background flag unset, but its result says it was launched async | hidden |
| A foreground agent, or a skill run in the chat | as before |

A row with no parent id is the main chat's own; it is never asked about.

Hidden means `hiddenFromChat`, the app's own mark: the row is stored, and only
the main chat skips it. The agent's own view draws from the agent's transcript
file and does not look at the mark.

`tests/hidden.test.js` runs the app's own functions, verbatim from 2.1.355
(`tests/upstream-2.1.355.js`), beside the patched check: the resumed agent
fails on the first and is hidden by the second.
