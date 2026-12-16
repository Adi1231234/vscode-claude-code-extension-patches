/* The box the person writes in, drawn as the app's own message box (one
   frame around the text and a row under it with a hint and the two
   buttons): an answer in a question (chat.js) and a new question (ask.js)
   both use it. A click anywhere in the frame puts the caret in the text.

   "Save" keeps what was written with the others not sent yet, for "Send
   all"; "Send now" sends it at once. It grows with its text up to MAX_PX;
   Enter saves, Ctrl+Enter sends now, Shift+Enter is a new line (none while
   an input method is composing). onSend(now) is told which; `hint` (if not
   the usual) is the line beside the buttons. load(sid, name) shows the
   draft kept for that box in that conversation (localStorage, so a restart
   keeps it). sent(sid, name, text) says that text went from that draft: it
   leaves the draft unless something else was typed there since - also when
   the box shows another draft by then - and answers whether the box itself
   was emptied. */
window.__ccQTComposer = window.__ccQTComposer || (function () {
    var P = window.__ccQTParts, MAX_PX = 160;
    var HINT = "Save holds it for Send all · Ctrl+Enter sends now";

    return function (placeholder, onSend, hint) {
        var wrap = P.el("div", "cc-qt-compose"), box = P.el("textarea", "cc-qt-compose-text"), key = null;
        var foot = P.el("div", "cc-qt-compose-foot");

        box.rows = 1;
        box.dir = "auto";
        box.placeholder = placeholder;
        box.setAttribute("aria-label", placeholder);
        var save = P.button("cc-qt-main cc-qt-save", "Save", function () { onSend(false); });
        var now = P.glyph(P.button("cc-qt-ghost cc-qt-now", null, function () { onSend(true); }), "send");
        now.appendChild(P.el("span", null, "Send now"));
        var buttons = P.el("div", "cc-qt-compose-btns");   // they wrap under the hint together
        buttons.appendChild(now);
        buttons.appendChild(save);
        foot.appendChild(P.el("span", "cc-qt-compose-hint", hint || HINT));
        foot.appendChild(buttons);
        wrap.appendChild(box);
        wrap.appendChild(foot);
        wrap.addEventListener("click", function (ev) { if (ev.target === wrap || ev.target === foot) box.focus(); });

        /* Its height follows the text; it scrolls only past MAX_PX. scrollHeight
           is whole pixels and a line 1.5 times the font is not, so a box that
           scrolled always would show a scrollbar for half a pixel. */
        function fit() {
            box.style.height = "auto";
            var h = box.scrollHeight;
            box.style.height = Math.min(h, MAX_PX) + "px";
            box.style.overflowY = h > MAX_PX ? "auto" : "";
        }

        function keep() {
            if (!key) return;
            try { if (box.value) localStorage.setItem(key, box.value); else localStorage.removeItem(key); } catch (e) {}
        }

        box.addEventListener("input", function () { keep(); fit(); });
        box.addEventListener("keydown", function (ev) {
            if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); onSend(ev.ctrlKey || ev.metaKey); }
        });

        return {
            el: wrap,
            value: function () { return box.value.trim(); },
            sent: function (sid, name, text) {
                var k = P.draftKey(sid, name);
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
                key = P.draftKey(sid, name);
                try { box.value = (key && localStorage.getItem(key)) || ""; } catch (e) { box.value = ""; }
                setTimeout(fit, 0);
            },
            focus: function () { box.focus(); }
        };
    };
})();
