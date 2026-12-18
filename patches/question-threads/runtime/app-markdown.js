/* A message's text in the Questions view, drawn as the chat draws it.

   Claude's: by the app's own markdown component (app/expose.js puts it on
   __ccAppMarkdown), in a React root of its own, with the panel's context the
   chat hands it (file links open, code colours). So lists, code, tables and
   links are CommonMark and GFM as in the chat, with the chat's own styles,
   and raw HTML in a message stays text, as there. The person's: as written,
   as the chat shows what was typed.

     claude(el, text, drawn)  draws into el; drawn() once it is in the panel,
                              its direction declared (lib/js/ccBidi.js)
     plain(el, text)          the text as written, its direction declared
     release(box)             lets go of every root drawn under box, before it
                              is emptied (a root holds the app's subscriptions)
     context(c)               the panel's context, from the header button

   Never blank: when the bundle had no markdown to give (its site was not
   found: apply.ps1 said [miss]) Claude's messages are drawn as written, and a
   message the markdown fails on falls back to its text (Boundary). */
window.__ccQTMarkdown = window.__ccQTMarkdown || (function () {
    var context, Boundary = null, OWN = "cc-qt-md";

    function app() {
        try { return window.__ccAppMarkdown ? window.__ccAppMarkdown() : null; } catch (e) { return null; }
    }

    /* An error boundary on the app's own Component class: its fallback in
       place of what failed to draw. */
    function boundary(a) {
        if (!Boundary) {
            Boundary = class extends a.component {
                static getDerivedStateFromError() { return { failed: true }; }
                render() { return this.state && this.state.failed ? this.props.fallback : this.props.children; }
            };
        }
        return Boundary;
    }

    function plain(el, text) {
        el.classList.add("cc-qt-plain");
        el.textContent = text;
        window.__ccQTParts.reads(el, text);
    }

    /* The markdown, and a ref on what holds it: React calls it once the whole
       message is in the panel, or the fallback in its place. */
    function tree(a, text, onIn) {
        var shown = function (node) { if (node) onIn(); };
        return a.jsx(boundary(a), {
            fallback: a.jsx("div", { ref: shown, className: "cc-qt-plain", children: text }),
            children: a.jsx("div", { ref: shown, children: a.jsx(a.markdown, { content: text, context: context }) })
        });
    }

    function claude(el, text, drawn) {
        var a = app();
        if (!a) { plain(el, text); drawn(); return; }
        el.classList.add(OWN);
        el.__ccQTRoot = a.roots.createRoot(el);
        el.__ccQTRoot.render(tree(a, text, function () {
            // one direction per message, as message-bidi decides it; the fallback has no blocks to count
            if (!window.__ccBidi.declare(el)) window.__ccQTParts.reads(el, text);
            drawn();
        }));
    }

    function release(box) {
        box.querySelectorAll("." + OWN).forEach(function (el) {
            if (el.__ccQTRoot) el.__ccQTRoot.unmount();
            el.__ccQTRoot = null;
        });
    }

    return { claude: claude, plain: plain, release: release, context: function (c) { context = c; } };
})();
