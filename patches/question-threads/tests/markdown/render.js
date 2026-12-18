/* In the patched panel (tests/markdown.test.mjs): each case drawn as the
   Questions view draws Claude's messages (runtime/app-markdown.js), and its
   CommonMark HTML parsed by the same page, both brought to one form so the
   two can be compared:

   - only the elements markdown makes are kept, with only `start` and `href`:
     what the app wraps them in (its root, its code block box) is unwrapped,
     and what it adds beside them (the code block's copy button) is left out
   - texts side by side are one text (the app draws a raw HTML block as a
     text and its line break as another), and the line breaks between blocks
     are left out on both sides; every other text is kept as it is

   __CASES__ is the case list. Resolves to [{ name, app, commonmark, dir }]. */
(function () {
    var DROP = { button: 1, svg: 1, style: 1, script: 1 }, UNWRAP = { div: 1, span: 1, template: 1 };
    var KEEP = ["start", "href"];

    function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

    /* A text, less the line break that only parts it from a block beside it
       ("Step one\n" before its sub-list is one text in CommonMark's HTML,
       two in the app's). Code keeps every character. */
    function text(node) {
        var v = node.nodeValue;
        if (node.parentNode && node.parentNode.closest && node.parentNode.closest("pre")) return esc(v);
        if (node.nextSibling && node.nextSibling.nodeType === 1) v = v.replace(/\s*\n\s*$/, "");
        if (node.previousSibling && node.previousSibling.nodeType === 1) v = v.replace(/^\s*\n\s*/, "");
        return /^\s*\n\s*$/.test(v) ? "" : esc(v);
    }

    function form(node) {
        if (node.nodeType === 3) return text(node);
        if (node.nodeType !== 1 && node.nodeType !== 11) return "";
        var inner = Array.prototype.map.call(node.childNodes, form).join("");
        var tag = node.nodeType === 1 ? node.localName : "template";
        if (DROP[tag]) return "";
        if (UNWRAP[tag]) return inner;
        var attrs = KEEP.filter(function (a) { return node.hasAttribute(a); })
            .map(function (a) { return " " + a + '="' + esc(node.getAttribute(a)) + '"'; }).join("");
        return "<" + tag + attrs + ">" + inner + "</" + tag + ">";
    }

    /* A copy with its texts side by side joined: the drawn tree is React's. */
    function joined(node) {
        var copy = node.cloneNode(true);
        copy.normalize();
        return form(copy);
    }

    function commonmark(html) {
        var t = document.createElement("template");
        t.innerHTML = html;
        return joined(t.content);
    }

    function draw(c) {
        return new Promise(function (resolve) {
            var box = document.createElement("div"), holder = document.createElement("div");
            holder.className = "cc-qt-msg-text";
            box.appendChild(holder);
            window.__ccDom.own(box);
            document.body.appendChild(box);
            window.__ccQTMarkdown.claude(holder, c.text, function () {
                var out = { name: c.name, app: joined(holder), commonmark: commonmark(c.commonmark), dir: holder.dir,
                    plain: holder.classList.contains("cc-qt-plain") || !!holder.querySelector(".cc-qt-plain") };
                window.__ccQTMarkdown.release(box);
                box.remove();
                resolve(out);
            });
        });
    }

    var cases = __CASES__, out = [];
    return cases.reduce(function (p, c) {
        return p.then(function () { return draw(c).then(function (r) { out.push(r); }); });
    }, Promise.resolve()).then(function () { return out; });
})()
