/* The Questions view: it covers the whole panel while open, and the chat
   under it goes on as before - nothing of the app's is hidden or unmounted,
   only drawn over. The header button opens and closes it (toggle); its own
   close button and Escape close it too, Escape first going from a question
   back to the list. While Claude waits on the person in the chat under it
   (a permission), a strip at its top says so, with a way back to the chat.

   Its panes: the list, one question (chat.js), a new question (ask.js). A
   narrow panel shows one at a time, a wide one the list beside the other
   (question-threads.css). Built on first open, kept after, redrawn on every
   change while open. Every node is ours (__ccDom.own), so the shared
   observer never wakes for it. While it is open, the rest of the page is
   inert: covered, it must not take focus (Tab reached the chat's buttons
   under it) or be read out. */
window.__ccQTView = window.__ccQTView || (function () {
    var P = window.__ccQTParts, S = window.__ccQTState, el = P.el;
    var root = null, listBox = null, chat = null, ask = null, sub = null, strip = null, opener = null;
    var awaited = null;   // a question just asked, opened once the host has it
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

    function counts(s) {
        if (!s.threads.length) return "";
        var open = s.threads.filter(function (t) { return t.state !== "done"; }).length;
        var waiting = s.threads.filter(function (t) { return t.state === "adi"; }).length;
        return open ? open + " open" + (waiting ? ", " + waiting + " waiting for you" : "") : "All answered";
    }

    function pane(name) { root.setAttribute("data-pane", name); }

    function render() {
        if (!root || root.hidden) return;
        if (awaited && S.thread(awaited)) { var a = awaited; awaited = null; pick(a); return; }
        var s = S.get(), id = chat.current(), name = root.getAttribute("data-pane");
        if (name === "chat" && !S.thread(id)) { chat.show(s, null); name = "list"; }
        pane(name);
        window.__ccQTList.draw(listBox, s, name === "chat" ? id : null, pick);
        if (name === "chat") chat.show(s, id);
        sub.textContent = counts(s);
        strip.hidden = !s.asking;
    }

    function pick(id) {
        awaited = null;
        chat.show(S.get(), id);
        pane("chat");
        render();
        chat.focus();
    }

    function back() {
        if (root.getAttribute("data-pane") !== "new") awaited = null;
        chat.show(S.get(), null);
        pane("list");
        render();
    }

    function asked(id) {
        awaited = id;
        back();
    }

    function newQuestion() {
        ask.reset(S.get().sid);
        pane("new");
        render();
        ask.focus();
    }

    function onKey(ev) {
        if (ev.key !== "Escape" || !root || root.hidden) return;
        ev.preventDefault();
        ev.stopPropagation();
        if (root.getAttribute("data-pane") !== "list") back(); else close();
    }

    function head() {
        var h = el("div", "cc-qt-head"), glyph = el("span", "cc-qt-head-glyph"), names = el("div", "cc-qt-head-names");
        glyph.innerHTML = window.__ccQTIcon();
        names.appendChild(el("div", "cc-qt-head-title", "Questions"));
        names.appendChild(sub = el("div", "cc-qt-head-sub"));
        var x = P.button("cc-qt-close", "×", close);
        x.setAttribute("aria-label", "Close questions");
        [glyph, names, P.button("cc-qt-act cc-qt-new", "New question", newQuestion), x].forEach(function (c) { h.appendChild(c); });
        return h;
    }

    function build() {
        root = el("div", "cc-qt");
        root.setAttribute("role", "dialog");
        root.setAttribute("aria-label", "Questions");
        root.setAttribute("aria-modal", "true");
        strip = el("div", "cc-qt-strip");
        strip.appendChild(el("span", null, "Claude is waiting for you in the chat."));
        strip.appendChild(P.button("cc-qt-act", "Show the chat", close));
        var body = el("div", "cc-qt-body");
        body.appendChild(listBox = el("div", "cc-qt-list"));
        chat = window.__ccQTChat.make({ back: back });
        ask = window.__ccQTAsk.make({ back: back, sent: asked });
        body.appendChild(chat.el);
        body.appendChild(ask.el);
        [head(), strip, body].forEach(function (c) { root.appendChild(c); });
        pane("list");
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
        shield(true);
        render();
        (root.querySelector(".cc-qt-row") || root.querySelector(".cc-qt-new")).focus();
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
