/* subagent-rows-hidden's site: where the panel decides, as a row arrives, that
   it belongs to an agent and stays out of the main chat. The row is stored with
   an option `hiddenFromChat`, which asks
   `belongs(<store>.agentMapAgents.peek(), messages, row.parent_tool_use_id)`.
   That call is wrapped, so a row the app already hides stays hidden. */
export default {
    web: {
        decision(t) {
            const options = t.objects(['hiddenFromChat']);
            const asks = options.flatMap((o) => t.find((n) => n.type === 'CallExpression' &&
                n.arguments.length === 3 && t.isCall(n.arguments[0], '*.agentMapAgents.peek') &&
                t.isPath(n.arguments[2], '*.parent_tool_use_id'), t.prop(o, 'hiddenFromChat')));
            const ask = t.one(asks, 'the check that a row belongs to an agent');
            return { ask: t.text(ask), args: ask.arguments.map((a) => t.text(a)).join(','), at: t.replace(ask) };
        },
    },
};
