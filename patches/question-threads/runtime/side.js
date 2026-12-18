/* The column at the start of the view (the right in an RTL panel): the
   questions list, and the strip at its end edge that resizes it (sash.js). Its button - the editor's own
   "side bar" glyph, in the view's head - shows the numbers only or the
   titles again: the way to do it with a single click, for whoever cannot
   drag (WCAG 2.2, 2.5.7). With no room for a wide list it is hidden.

   It is laid out again whenever the view's body changes size (a narrower
   panel can leave no room for a wide list: list-width.js) - pushed by a
   ResizeObserver, never polled - and after each thing the person does.

   Over the list, the filter by state (filter.js); changed() redraws.
   make(body, list, changed) wraps the list element; answers
   { side, sash, fold }: the first two go in `body`, the button in the head. */
window.__ccQTSide = window.__ccQTSide || (function () {
    var W = window.__ccQTWidth, P = window.__ccQTParts;

    function make(body, list, changed) {
        var side = P.el("aside", "cc-qt-side"), dom = window.__ccDom, root = null;
        var fold = P.button("cc-qt-icon cc-qt-fold", null, function () { W.toggle(); fit(); });
        side.id = "cc-qt-side";
        fold.appendChild(P.glyph(P.el("span", "cc-qt-fold-wide"), "sidebar"));
        fold.appendChild(P.glyph(P.el("span", "cc-qt-fold-narrow"), "sidebarOff"));
        fold.setAttribute("aria-controls", side.id);
        side.appendChild(window.__ccQTFilter.make(changed));
        side.appendChild(list);
        var sash = window.__ccQTSash.make(side, fit);

        function fit() {
            root = root || body.closest(".cc-qt");
            var f = W.fit(root, window.__ccPlace.css(body.getBoundingClientRect().width));
            sash.update(f);
            dom.setAttr(fold, "aria-expanded", String(!f.narrow));
            dom.setAttr(fold, "aria-label", f.narrow ? "Show the questions' titles" : "Show only the questions' numbers");
            dom.setAttr(fold, "hidden", !f.roomy);
        }

        new ResizeObserver(fit).observe(body);
        return { side: side, sash: sash.el, fold: fold };
    }

    return { make: make };
})();
