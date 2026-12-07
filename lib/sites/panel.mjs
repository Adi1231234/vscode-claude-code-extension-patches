/* The panel page the host renders (lib/Extension.ps1, $Ctx.Nonce): the nonce
   of the app's module <script>, read off the template literal that writes
   `<script ... nonce="${n}" src="${s}" type="module">`. */
export default {
    host: {
        nonce(t) {
            const hits = [];
            for (const tl of t.find((n) => n.type === 'TemplateLiteral')) {
                const q = tl.quasis.map((x) => x.value.raw);
                for (let i = 0; i + 2 < q.length; i++) {
                    if (/nonce="$/.test(q[i]) && /^" src="$/.test(q[i + 1]) && /^" type="module"/.test(q[i + 2]))
                        hits.push(tl.expressions[i]);
                }
            }
            return { nonce: t.name(t.one(hits, 'the module script tag')) };
        },
    },
};
