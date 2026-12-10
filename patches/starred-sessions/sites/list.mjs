/* The session list (Local / Cloud), found by its props. Every edit is placed
   by what the code means: the tab state is the `useState("local")` pair, the
   side the list reads is the `<flag> ? <tab> : "local"` that follows it, and
   the rest hang off those two names. Each edit carries its offset, so the
   patch can apply them from the end of the bundle back and none moves the
   text another one is found by. */

import { groups } from './groups.mjs';

const isId = (n, name) => n?.type === 'Identifier' && (name === undefined || n.name === name);
/* `<side> === "<value>"`. */
const sideIs = (t, n, side, value) => n?.type === 'BinaryExpression' && n.operator === '===' &&
    isId(n.left, side) && t.isString(n.right, value);

/* `[tab, setTab] = useState("local")`. */
const tabDecls = (t, body) => t.nodes('VariableDeclarator', (d) => d.id.type === 'ArrayPattern' &&
    d.id.elements.length === 2 && t.isCall(d.init) && isId(d.init.callee) && d.init.arguments.length === 1 &&
    t.isString(d.init.arguments[0], 'local'), body);

function tabState(t, body) {
    const d = t.one(tabDecls(t, body), 'the list\'s tab state');
    return { tab: t.name(d.id.elements[0]), setTab: t.name(d.id.elements[1]), useState: t.name(d.init.callee) };
}

/* `side = <claudeai> ? tab : "local"`: the side every Local check reads. */
function side(t, body, tab) {
    const d = t.one(t.nodes('VariableDeclarator', (n) => n.init?.type === 'ConditionalExpression' && isId(n.id) &&
        isId(n.init.test) && isId(n.init.consequent, tab) && t.isString(n.init.alternate, 'local'), body), 'the list\'s side');
    return { name: t.name(d.id), flag: t.name(d.init.test), init: d.init };
}

/* `sessions = side === "local" ? <local> : <remote>`: what the list shows. */
function shown(t, body, sideName) {
    return t.one(t.nodes('VariableDeclarator', (n) => n.init?.type === 'ConditionalExpression' &&
        sideIs(t, n.init.test, sideName, 'local') && isId(n.init.consequent) && isId(n.init.alternate), body),
    'the sessions the list shows').init;
}

/* `setTab(<session>.isRemote.value ? "remote" : "local")` in the effect that
   follows the active session, and that effect's hook. */
function followActive(t, body, setTab) {
    const call = t.one(t.nodes('CallExpression', (n) => isId(n.callee, setTab) && n.arguments.length === 1 &&
        n.arguments[0].type === 'ConditionalExpression' && t.isString(n.arguments[0].consequent, 'remote') &&
        t.isString(n.arguments[0].alternate, 'local'), body), 'the tab following the active session');
    const effect = t.up(call, (n) => n.type === 'CallExpression' && isId(n.callee) && n.arguments.length === 2 &&
        n.arguments[1].type === 'ArrayExpression') ?? t.miss('no effect around the tab follower');
    return { arg: call.arguments[0], useEffect: t.name(effect.callee) };
}

/* A tab button: `button({onClick: () => {...; setTab("<value>")}})`. */
function tabButton(t, body, setTab, value) {
    const set = t.one(t.nodes('CallExpression', (n) => isId(n.callee, setTab) && t.isString(n.arguments[0], value) &&
        t.up(n, (p) => p.type === 'Property' && t.keyOf(p) === 'onClick'), body), `the ${value} tab`);
    return t.up(set, (n) => n.type === 'CallExpression' && n.arguments[1]?.type === 'ObjectExpression' &&
        t.isString(n.arguments[0], 'button')) ?? t.miss(`no button around the ${value} tab`);
}

/* The Local tab is pressed while `side === "local"`, and Starred is the Local
   side too: there it asks the tab instead. */
function localTab(t, body, setTab, sideName) {
    const button = tabButton(t, body, setTab, 'local');
    const reads = t.nodes('BinaryExpression', (n) => sideIs(t, n, sideName, 'local'), button.arguments[1]);
    if (!reads.length) t.miss('the Local tab does not read the side');
    return reads.map((n) => ({ kind: 'localTab', pos: n.left.start, at: t.replace(n.left) }));
}

/* The Cloud tab button. The Starred tab goes after it, built with the same
   factory and class map. */
function cloudTab(t, body, setTab) {
    const button = tabButton(t, body, setTab, 'remote');
    const cls = t.prop(button.arguments[1], 'className')?.value;
    const tabCls = cls?.type === 'TemplateLiteral' && cls.expressions.find((e) => t.isPath(e, '*.tab'));
    if (!tabCls) t.miss('the Cloud tab has no tab class');
    return { node: button, jsx: t.name(button.callee), css: t.name(tabCls.object) };
}

/* The local list's empty text, `<div className=*.nullStateText>"..."`, in the
   branch for the Local side. */
function emptyText(t, body, sideName) {
    const objs = t.nodes('ObjectExpression', (o) => t.isPath(t.prop(o, 'className')?.value, '*.nullStateText') &&
        t.prop(o, 'children')?.value.type === 'Literal', body).filter((o) => {
        const c = t.up(o, (n) => n.type === 'ConditionalExpression' && sideIs(t, n.test, sideName, 'remote'));
        return c && o.start >= c.alternate.start && o.end <= c.alternate.end;
    });
    return t.prop(t.one(objs, 'the local list\'s empty text'), 'children').value;
}

/* Every hook dependency list that names the side gets the tab too: Local and
   Starred are one side, and what resets on a side change resets on either. */
function deps(t, body, sideName) {
    return t.nodes('ArrayExpression', (a) => t.isCall(a.parent) && a.parent.arguments.at(-1) === a &&
        a.elements.some((e) => isId(e, sideName)), body);
}

export function list(t) {
    // the list itself, not a wrapper passing the same props on: it holds the tab
    const fn = t.one(t.componentsWith(['localSessions', 'remoteSessions', 'onArchiveSession'])
        .filter((f) => tabDecls(t, f.body).length), 'the session list');
    const body = fn.body;
    const st = tabState(t, body);
    const sd = side(t, body, st.tab);
    const sh = shown(t, body, sd.name);
    const fl = followActive(t, body, st.setTab);
    const cloud = cloudTab(t, body, st.setTab);
    const empty = emptyText(t, body, sd.name);
    const edits = [
        { kind: 'hooks', pos: body.start + 1, at: t.at(body.start + 1) },
        { kind: 'side', pos: sd.init.start, at: t.replace(sd.init) },
        { kind: 'shown', pos: sh.start, at: t.replace(sh), text: t.text(sh) },
        { kind: 'follow', pos: fl.arg.start, at: t.replace(fl.arg), text: t.text(fl.arg) },
        { kind: 'tab', pos: cloud.node.end, at: t.after(cloud.node) },
        { kind: 'empty', pos: empty.start, at: t.replace(empty), text: t.text(empty) },
        groups(t, body),
        ...localTab(t, body, st.setTab, sd.name),
        ...deps(t, body, sd.name).map((a) => ({ kind: 'dep', pos: a.end - 1, at: t.at(a.end - 1, 'right') })),
    ];
    return {
        ...st, flag: sd.flag, useEffect: fl.useEffect, jsx: cloud.jsx, css: cloud.css,
        sessions: t.bound(fn.params[0], 'localSessions'), edits,
    };
}
