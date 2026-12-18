/* The Questions view: it covers the whole panel while open, and the chat
   under it goes on as before - nothing of the app's is hidden or unmounted,
   only drawn over. The header button opens and closes it (toggle); its own
   close button and Escape close it too, Escape first leaving a new question.
   While Claude waits on the person in the chat under it (a permission), a
   strip at its top says so, with a way back to the chat. "Send all" in its
   head sends every answer saved and not sent yet.

   The list is always there, at the start side - the right in the RTL
   panel (patches/rtl), the left in an LTR one - as a sidebar the
   person resizes or narrows to the numbers only (side.js); beside it one
   question (chat.js) or a new question (ask.js). Which question, and
   whether it counts as read, is selection.js. Built on first open, kept after, redrawn on every
   change while open. Every node is ours (__ccDom.own), so the shared
   observer never wakes for it. While it is open, the rest of the page is
   inert: covered, it must not take focus (Tab reached the chat's buttons
   under it) or be read out. */
window.__ccQTView = window.__ccQTView || (function () {
    var P = window.__ccQTParts, S = window.__ccQTState, Sel = window.__ccQTSelection, el = P.el;
    var root = null, listBox = null, chat = null, ask = null, head = null, strip = null, opener = null, none = null, noneText = null;
    var sid = null;       // the conversation the panes were last drawn for
    var shielded = [];    // what open() made inert, given back by close()

    function shield(on) {
        if (on) {
            Array.prototype.forEach.call(document.body.children, function (c) {
                if (c !== root && !c.inert) { c.inert = true; shielded.push(c); }
            });
        } else {
            shielded.forEach(function (c) { c.inert = false; });
            shielded = [];
        }
    }

    function pane(name) { root.setAttribute("data-pane", name); }

    function render() {
        if (!root || root.hidden) return;
        var s = S.get();
        if (s.sid !== sid) { sid = s.sid; ask.reset(sid); }   // a new question's draft is per conversation
        var id = Sel.current(s);
        chat.show(s, id, Sel.isRead(id));   // first: what it marks read, the list then shows so
        window.__ccQTList.draw(listBox, s, id, pick);
        root.setAttribute("data-empty", id ? "no" : "yes");
        noneText.textContent = id ? "" : window.__ccQTList.empty(s);
        head.update(s);
        strip.hidden = !s.asking;
    }

    function pick(id) {
        Sel.pick(id);
        pane("chat");
        render();
        chat.focus();
    }

    /* The person acted in the question shown: its replies count as read. */
    function engaged() {
        if (Sel.engage()) render();
    }

    function back() {
        pane("chat");
        render();
    }

    function newQuestion() {
        ask.reset(S.get().sid);
        pane("new");
        render();
        ask.focus();
    }

    /* Escape leaves a new question, else closes; Alt+Up / Alt+Down go to the
       question above or below (nav.js), from wherever the focus is. */
    function onKey(ev) {
        if (!root || root.hidden) return;
        var by = ev.altKey && { ArrowUp: -1, ArrowDown: 1 }[ev.key];
        if (ev.key !== "Escape" && !by) return;
        ev.preventDefault();
        ev.stopPropagation();
        if (by) { var to = window.__ccQTNav.step(S.get(), chat.current(), by); if (to) pick(to); }
        else if (root.getAttribute("data-pane") === "new") back(); else close();
    }

    /* No question to show: what the view says, and the way to ask one. */
    function emptyState() {
        var box = el("div", "cc-qt-none"), mark = el("div", "cc-qt-none-mark");
        mark.innerHTML = window.__ccQTIcon();
        noneText = el("p", "cc-qt-none-text");
        [mark, noneText, P.glyph(P.button("cc-qt-ghost", null, newQuestion), "plus")].forEach(function (c) { box.appendChild(c); });
        box.lastChild.appendChild(el("span", null, "New question"));
        return box;
    }

    function build() {
        root = el("div", "cc-qt");
        root.setAttribute("role", "dialog");
        root.setAttribute("aria-label", "Questions");
        root.setAttribute("aria-modal", "true");
        strip = el("div", "cc-qt-strip");
        strip.appendChild(el("span", "cc-qt-strip-text", "Claude is waiting for you in the chat."));
        strip.appendChild(P.button("cc-qt-ghost", "Show the chat", close));
        var body = el("div", "cc-qt-body");
        listBox = el("nav", "cc-qt-list");
        listBox.setAttribute("aria-label", "Questions list");
        chat = window.__ccQTChat.make({ engaged: engaged, next: pick });
        ask = window.__ccQTAsk.make({ back: back, sent: pick });
        none = emptyState();
        var side = window.__ccQTSide.make(body, listBox, render);
        window.__ccQTList.keys(listBox);
        [side.side, side.sash, chat.el, ask.el, none].forEach(function (c) { body.appendChild(c); });
        head = window.__ccQTHead.make({ newQuestion: newQuestion, close: close, tools: [side.fold] });
        [head.el, strip, body].forEach(function (c) { root.appendChild(c); });
        pane("chat");
        if (window.__ccDom) window.__ccDom.own(root);
        document.addEventListener("keydown", onKey, true);
        document.body.appendChild(root);
        S.onChange(render);
    }

    function open() {
        if (root && !root.hidden) return;
        opener = document.activeElement;
        if (!root) build();
        root.hidden = false;
        window.__ccDom.setAttr(root, "data-dir", P.layout(root));   // what CSS cannot ask: its cursors, its glyphs
        shield(true);
        Sel.unchosen();   // shown again by itself, not chosen
        pane("chat");
        render();
        (root.querySelector(".cc-qt-row-on") || root.querySelector(".cc-qt-new")).focus();
    }

    function close() {
        if (!root || root.hidden) return;
        root.hidden = true;
        shield(false);
        if (opener && opener.isConnected) opener.focus();
    }

    function toggle() { if (root && !root.hidden) close(); else open(); }

    return { open: open, close: close, toggle: toggle };
})();
