/* A bundle in the form 2.1.339 moved to: a module's values are declared bare
   at the top (`var a, b;`) and assigned inside its lazy init
   (`var init = C(() => { a = ...; b = ...; })`), not where they are declared.
   Six site queries broke on that release, two of them on this alone.

   Every top-level `var/let/const a = x, b = y;` becomes
   `var a, b; (() => { a = (x); b = (y); })();` - the same values in the same
   order, so the bundle still means what it meant, in the shape a release can
   take next. A statement that destructures (`var {a} = x`) is left as it is:
   the bundler's own helpers at the head are written that way in both forms. */
import { loadTree } from '../../../lib/ast/tree.mjs';

export function lazyInit(src) {
    const { ast } = loadTree(src);
    const edits = [];
    for (const s of ast.body) {
        if (s.type !== 'VariableDeclaration') continue;
        if (s.declarations.some((d) => d.id.type !== 'Identifier')) continue;
        const set = s.declarations.filter((d) => d.init);
        if (!set.length) continue;
        const names = s.declarations.map((d) => d.id.name).join(', ');
        const body = set.map((d) => `${d.id.name} = (${src.slice(d.init.start, d.init.end)});`).join(' ');
        edits.push({ start: s.start, end: s.end, text: `var ${names}; (() => { ${body} })();` });
    }
    let out = src;
    for (const e of edits.reverse()) out = out.slice(0, e.start) + e.text + out.slice(e.end);
    return { text: out, moved: edits.length };
}
