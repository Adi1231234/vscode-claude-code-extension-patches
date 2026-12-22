/* Does a row that carries a parent id belong to an agent working apart from the
   main chat? Asked only after the app itself said no.
     agents    the panel's agents by task id
     messages  the conversation as loaded (after a compaction: only its end)
     id        the row's parent_tool_use_id, the call that started its agent
   A row with no parent id is the main chat's own and never gets here. */
(() => {
  const ASYNC = "Async agent launched successfully";
  const callsOf = (agent) => [agent.toolUseId, ...(agent.wakeToolUseIds || [])].filter(Boolean);

  const find = (messages, id) => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const message = messages[i];
      if (message.type !== "assistant") continue;
      const block = message.content.find((b) => b.content.type === "tool_use" && b.content.id === id);
      if (block) return { message, block };
    }
  };

  const startedAsync = (block) => {
    const content = block.toolResult?.value?.content;
    const text = typeof content === "string" ? content : content?.[0]?.text;
    return typeof text === "string" && text.startsWith(ASYNC);
  };

  window.__ccAgentRow = (agents, messages, id) => {
    const owner = [...agents.values()].find((agent) => callsOf(agent).includes(id));
    if (owner?.isBackgrounded === false) return false;
    // The app draws a background agent on its latest call (a resume is one too).
    const call = find(messages, owner ? callsOf(owner).at(-1) : id);
    if (!call) return true;
    return owner?.isBackgrounded ? !!call.message.hiddenFromChat : startedAsync(call.block);
  };
})();
