/* The panel page the host renders, read off the template literal that writes
   the app's module script, `<script ... nonce="${n}" src="${s}" type="module"></script>`:
   its nonce (lib/Extension.ps1, $Ctx.Nonce), and the point right after that
   tag, where the panel scripts go (lib/PanelScripts.ps1). Read by what the text
   says (`cooked`), not how it is written: a bundler may write `</script>` as
   `<\/script>` or a line break as `\n` (a re-mangled 2.1.337 did both). */
const CLOSE = /<\\?\/script>/;

function moduleTag(t) {
    const hits = [];
    for (const tl of t.nodes('TemplateLiteral')) {
        const q = tl.quasis.map((x) => x.value.cooked ?? '');
        for (let i = 0; i + 2 < q.length; i++) {
            if (/nonce="$/.test(q[i]) && /^" src="$/.test(q[i + 1]) && /^" type="module"/.test(q[i + 2]))
                hits.push({ nonce: tl.expressions[i], tail: tl.quasis[i + 2] });
        }
    }
    return t.one(hits, 'the module script tag');
}

export default {
    host: {
        nonce(t) {
            return { nonce: t.name(moduleTag(t).nonce) };
        },
        slot(t) {
            const { tail } = moduleTag(t);
            // in the source itself: `raw` has its CRLFs turned to LF, so an
            // index into it drifts from the source by one per line break
            const m = CLOSE.exec(t.src.slice(tail.start, tail.end));
            if (!m) t.miss('the module script tag is not closed in the same piece');
            return { at: t.at(tail.start + m.index + m[0].length, 'left') };
        },
    },
};
