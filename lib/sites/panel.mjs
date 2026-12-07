/* The panel page the host renders, read off the template literal that writes
   the app's module script, `<script ... nonce="${n}" src="${s}" type="module"></script>`:
   its nonce (lib/Extension.ps1, $Ctx.Nonce), and the point right after that
   tag, where the panel scripts go (lib/PanelScripts.ps1). */
function moduleTag(t) {
    const hits = [];
    for (const tl of t.find((n) => n.type === 'TemplateLiteral')) {
        const q = tl.quasis.map((x) => x.value.raw);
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
            const end = tail.value.raw.indexOf('</script>');
            if (end < 0) t.miss('the module script tag is not closed in the same piece');
            return { at: t.at(tail.start + end + '</script>'.length, 'left') };
        },
    },
};
