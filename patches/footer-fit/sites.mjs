/* footer-fit's sites.
   ladder: the fitter's `switch (<stage>)` that climbs 0 -> 1 -> 2 and stays at
     2. Told by those three cases and nothing else, so a fitter that grows a
     stage of its own is left alone rather than given two meanings.
   footer: the input footer, the component whose state hook holds
     `{stage: 0, tick: 0}`. The stage it renders from (`<state>.stage`, read
     into a local) is capped, the rungs go on the row beside its
     "data-fit-stage", and the overflow button right before its submit button.
   menu: the "+" menu's CSS-module map, by its keys. */
const MENU_KEYS = ['addButtonContainer', 'addButton', 'addButtonSquare', 'menuPopup', 'menuItem', 'menuItemIcon', 'menuItemLabel'];
const returns = (c, test, value) => c.test?.value === test && c.consequent.length === 1 &&
    c.consequent[0].type === 'ReturnStatement' && c.consequent[0].argument?.value === value;

export default {
    web: {
        ladder(t) {
            const sw = t.one(t.nodes('SwitchStatement', (n) => n.discriminant.type === 'Identifier' &&
                n.cases.length === 3 && returns(n.cases[0], 0, 1) && returns(n.cases[1], 1, 2) && returns(n.cases[2], 2, 2)),
                'the footer fit ladder');
            return { stage: t.name(sw.discriminant), at: t.replace(sw) };
        },
        footer(t) {
            const hook = t.one(t.nodes('VariableDeclarator', (n) => n.id.type === 'ArrayPattern' &&
                t.isCall(n.init) && n.init.arguments[0]?.type === 'ObjectExpression' &&
                t.keysOf(n.init.arguments[0]).join() === 'stage,tick'), 'the footer\'s stage state');
            const state = t.name(hook.id.elements[0]);
            const fn = t.up(hook, t.isFunction);
            const read = t.one(t.nodes('VariableDeclarator', (n) => n.id.type === 'Identifier' &&
                t.isPath(n.init, `${state}.stage`), fn.body), 'the stage it renders from');
            const attr = t.one(t.nodes('Property', (n) => t.keyOf(n) === 'data-fit-stage' &&
                t.isPath(n.value, read.id.name), fn.body), 'its data-fit-stage');
            const submit = t.one(t.nodes('CallExpression', (n) => t.isString(n.arguments[0], 'button') &&
                t.isString(t.prop(n.arguments[1], 'type')?.value, 'submit'), fn.body), 'its submit button');
            return {
                state, jsx: t.name(submit.callee),
                stage: t.replace(read.init), attr: t.after(attr), more: t.before(submit),
            };
        },
        menu(t) {
            const o = t.one(t.objects(MENU_KEYS).filter((n) => n.parent.type === 'VariableDeclarator'), 'the "+" menu class map');
            return { css: t.name(o.parent.id) };
        },
    },
};
