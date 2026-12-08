/* subagent-stream-flags' site: `agentProgressSummaries` of the options the panel
   launches every chat with - the one object that carries `onUserDialog` beside
   it (the SDK client's initialize() payload has the key too, and no onUserDialog).
   Taken by key, so its neighbours' values (promptSuggestions turned on in
   2.1.325) and their order do not matter. */
export default {
    host: {
        flags(t) {
            const o = t.one(t.objects(['agentProgressSummaries', 'onUserDialog'])
                .filter((n) => n.type === 'ObjectExpression'), 'the launch options');
            if (t.keysOf(o).includes('forwardSubagentText')) t.miss('the launch options set forwardSubagentText already');
            return { at: t.replace(t.prop(o, 'agentProgressSummaries')) };
        },
    },
};
