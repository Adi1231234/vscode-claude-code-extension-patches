/* The box the person writes in, with its send button: an answer in a
   question (chat.js) and a new question (ask.js) both use it.

   It grows with its text up to MAX_PX, Enter sends and Shift+Enter is a new
   line (not while an input method is composing), and the draft is kept in
   localStorage under the key load() gave it, until clear(). */
window.__ccQTComposer = window.__ccQTComposer || (function () {
    var P = window.__ccQTParts, MAX_PX = 160;

    return function (placeholder, label, onSend) {
        var wrap = P.el("div", "cc-qt-compose"), box = P.el("textarea", "cc-qt-input"), key = null;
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
            clear: function () { box.value = ""; keep(); fit(); },
            load: function (k) {
                key = k;
                try { box.value = (k && localStorage.getItem(k)) || ""; } catch (e) { box.value = ""; }
                setTimeout(fit, 0);
            },
            focus: function () { box.focus(); }
        };
    };
})();
