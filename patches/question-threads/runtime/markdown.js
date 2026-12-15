/* The little markdown a question is written in: paragraphs, "-" / "*" and
   "1." lists, "#" to "######" headings, ``` code blocks, and **bold** and `code` inside a
   line. Built as elements with text nodes, never as HTML, so nothing written
   in a message can become markup. Anything else stays as written. Each
   element has a class of ours, so its rules are tried on it alone.
   __ccQTMarkdown(text) -> a DocumentFragment. */
window.__ccQTMarkdown = window.__ccQTMarkdown || (function () {
    var INLINE = /(\*\*[^*]+\*\*|`[^`]+`)/;

    function inline(parent, line) {
        line.split(INLINE).forEach(function (part) {
            if (!part) return;
            var bold = /^\*\*[^*]+\*\*$/.test(part), code = /^`[^`]+`$/.test(part);
            if (!bold && !code) { parent.appendChild(document.createTextNode(part)); return; }
            var x = document.createElement(bold ? "strong" : "code");
            x.className = bold ? "cc-qt-md-b" : "cc-qt-md-code";
            x.textContent = bold ? part.slice(2, -2) : part.slice(1, -1);
            parent.appendChild(x);
        });
    }

    function lines(parent, list) {
        list.forEach(function (line, i) {
            if (i) parent.appendChild(document.createElement("br"));
            inline(parent, line);
        });
    }

    function item(line) {
        var m = /^\s*(?:([-*])|(\d+)[.)])\s+(.*)$/.exec(line);
        return m ? { ordered: !m[1], text: m[3] } : null;
    }

    function heading(frag, text) {
        var h = document.createElement("div");
        h.className = "cc-qt-md-h";
        inline(h, text);
        frag.appendChild(h);
    }

    function listOf(frag, items) {
        var l = document.createElement(items[0].ordered ? "ol" : "ul");
        l.className = "cc-qt-md-l";
        items.forEach(function (it) {
            var li = document.createElement("li");
            inline(li, it.text);
            l.appendChild(li);
        });
        frag.appendChild(l);
    }

    function codeBlock(frag, list) {
        var pre = document.createElement("pre");
        pre.className = "cc-qt-md-pre";
        pre.textContent = list.join("\n");
        frag.appendChild(pre);
    }

    function para(frag, list) {
        var p = document.createElement("p");
        p.className = "cc-qt-md-p";
        lines(p, list);
        frag.appendChild(p);
    }

    /* One block (lines with no blank line between them): headings on their
       own, list items gathered into a list, the lines between into a
       paragraph - "Options:" right above its list is common. */
    function block(frag, list) {
        var text = [], items = [];
        function close() {
            if (text.length) para(frag, text);
            if (items.length) listOf(frag, items);
            text = [];
            items = [];
        }
        list.forEach(function (line) {
            var head = /^(#{1,6})\s+(.*)$/.exec(line), it = item(line);
            if (head) { close(); heading(frag, head[2]); }
            else if (it) { if (text.length || (items.length && items[0].ordered !== it.ordered)) close(); items.push(it); }
            else { if (items.length) close(); text.push(line); }
        });
        close();
    }

    return function (text) {
        var frag = document.createDocumentFragment(), run = [], code = null;
        function flush() { if (run.length) block(frag, run); run = []; }
        String(text || "").replace(/\r\n?/g, "\n").split("\n").forEach(function (line) {
            if (/^\s*```/.test(line)) {
                if (code) { codeBlock(frag, code); code = null; }
                else { flush(); code = []; }
                return;
            }
            if (code) code.push(line);
            else if (line.trim()) run.push(line);
            else flush();
        });
        flush();
        if (code) codeBlock(frag, code);   // a fence never closed runs to the end, as in CommonMark
        return frag;
    };
})();
