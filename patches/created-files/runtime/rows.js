/* The dialog's tree rows: a folder (dirRow.js), a file (reveal, delete, and the same
   in its menu with "Copy path"), or "more" (the next page of a big folder). A chat
   at work changes its list every moment, so rows are matched by key and only what
   changed is touched: rebuilding threw the scroll position and the keyboard focus
   away on every update. The host builds the rows (host/treeRows.js); this only draws. */
window.__ccCFRows = window.__ccCFRows || (function () {
    var G = window.__ccCFGlyphs, P = window.__ccCFParts, M = window.__ccCFRowMenu, el = P.el;
    var INDENT = 14, START = 6;

    function shell(row, glyph, cls) {
        var node = el("div", "cc-cf-node " + cls), line = el("div", "cc-cf-row");
        node.setAttribute("data-key", row.key);   // feedback.js finds the row a copy was asked on
        var twisty = el("span", "cc-cf-twisty");
        if (row.kind === "dir") twisty.innerHTML = G.chevron;
        var icon = el("span", "cc-cf-icon");
        icon.innerHTML = glyph;
        line.appendChild(twisty);
        line.appendChild(icon);
        node.appendChild(line);
        return { node: node, line: line, icon: icon };
    }

    function fileRow(row, send) {
        var s = shell(row, G.file, "cc-cf-file");
        var name = el("span", "cc-cf-name", row.name), mark = el("span", "cc-cf-agent");
        name.title = row.path;
        s.line.appendChild(name);
        s.line.appendChild(mark);   // the subagent that made it (agents.js), empty for the chat's own
        s.line.appendChild(P.iconButton("cc-cf-reveal", "Show in file explorer", G.reveal, function () { send({ op: "reveal", path: row.path }); }));
        s.line.appendChild(P.iconButton("cc-cf-del", "Delete to Recycle Bin", G.trash, function () { send({ op: "delete", path: row.path }); }));
        function menu() { return M.forFile(row, s.line, send); }
        s.line.oncontextmenu = function (ev) { ev.preventDefault(); window.__ccMenu.show(name, menu()); };
        s.line.onkeydown = function (ev) { if (M.isMenuKey(ev)) { ev.preventDefault(); window.__ccMenu.show(name, menu()); } };
        s.update = function (r) {
            var who = window.__ccCFAgents.markOf(window.__ccCFState.get(), r.agent);
            window.__ccDom.setText(mark, who);
            window.__ccDom.setAttr(mark, "title", who ? "Made by the subagent: " + who : null);
        };
        return s;
    }

    function moreRow(row, send) {
        var s = shell(row, "", "cc-cf-more"), now = row;
        var b = P.button("cc-cf-more-btn");
        b.onclick = function () { send({ op: "more", key: now.folder }); };
        s.line.appendChild(b);
        s.update = function (r) { now = r; window.__ccDom.setText(b, "Show more (" + r.left.toLocaleString("en-US") + " left here)"); };
        return s;
    }

    var MAKE = {
        dir: function (row, send) { return window.__ccCFDirRow.make(row, send, shell); },
        file: fileRow,
        more: moreRow
    };

    /* A keeper of one list's rows: sync(rows) makes the list match, in order. */
    function list(host, send) {
        var made = new Map();
        return function sync(rows) {
            var wanted = new Set(rows.map(function (r) { return r.key; }));
            made.forEach(function (m, k) { if (!wanted.has(k)) { m.node.remove(); made.delete(k); } });
            var at = host.firstChild;
            rows.forEach(function (r) {
                var m = made.get(r.key);
                if (!m) { m = MAKE[r.kind](r, send); made.set(r.key, m); }
                m.update(r);
                // A folder above can be joined or split as files come, which moves this row's depth.
                window.__ccDom.setStyle(m.line, "padding-inline-start", (START + r.depth * INDENT) + "px");
                if (m.node === at) at = at.nextSibling;
                else host.insertBefore(m.node, at);
            });
        };
    }

    return { list: list };
})();
