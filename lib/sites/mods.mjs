/* The chat CLI's spawn arguments (lib/Mods.ps1, Add-ModsToSpawn): the
   `extraArgs` object that carries "replay-user-messages". Since 2.1.322 the
   bundled SDK's query() builds an extraArgs of its own, and 2.1.323's
   prompt-suggestions helper a third; only the chat's carries that key. */
export default {
    host: {
        spawnArgs(t) {
            const o = t.one(t.find((n) => n.type === 'ObjectExpression' && t.keyOf(n.parent) === 'extraArgs' &&
                t.keysOf(n).includes('replay-user-messages')), 'the chat spawn\'s extraArgs');
            return { at: t.at(o.start + 1, 'left') };
        },
    },
};
