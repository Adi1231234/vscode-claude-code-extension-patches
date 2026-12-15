/* The box the person writes in, with its send button: an answer in a
   question (chat.js) and a new question (ask.js) both use it.

   It grows with its text up to MAX_PX, Enter sends and Shift+Enter is a new
   line (not while an input method is composing). load(sid, name) shows the
   draft kept for that box in that conversation (localStorage, so a restart
   keeps it). sent(sid, name, text) says that text went from that draft: it
   leaves the draft unless something else was typed there since - also when
   the box shows another draft by then - and answers whether the box itself
   was emptied. */
window.__ccQTComposer = window.__ccQTComposer || (function () {
    var P = window.__ccQTParts, MAX_PX = 160, DRAFT = "cc-qt-draft:";

    return function (placeholder, label, onSend) {
        var wrap = P.el("div", "cc-qt-compose"), box = P.el("textarea", "cc-qt-input"), key = null;

        function keyOf(sid, name) { return sid && name != null ? DRAFT + sid + ":" + name : null; }
        box.rows = 1;
        box.dir = "auto";
        box.placeholder = placeholder;
        wrap.appendChild(box);
        wrap.appendChild(P.button("cc-qt-send", label, onSend));

        function fit() { box.style.height = "auto"; box.style.height = Math.min(box.scrollHeight, MAX_PX) + "px"; }

        function keep() {
            if (!key) return;
            try { if (box.value) localStorage.setItem(key, box.value); else localStorage.removeItem(key); } catch (e) {}
        }

        box.addEventListener("input", function () { keep(); fit(); });
        box.addEventListener("keydown", function (ev) {
            if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); onSend(); }
        });

        return {
            el: wrap,
            value: function () { return box.value.trim(); },
            sent: function (sid, name, text) {
                var k = keyOf(sid, name);
                if (k && k === key) {
                    if (box.value.trim() !== text) return false;
                    box.value = "";
                    keep();
                    fit();
                    return true;
                }
                try { if (k && (localStorage.getItem(k) || "").trim() === text) localStorage.removeItem(k); } catch (e) {}
                return false;
            },
            load: function (sid, name) {
                key = keyOf(sid, name);
                try { box.value = (key && localStorage.getItem(key)) || ""; } catch (e) { box.value = ""; }
                setTimeout(fit, 0);
            },
            focus: function () { box.focus(); }
        };
    };
})();
