/* The strip between a question and the list, that resizes the list: the
   W3C window splitter (role separator, its value the list's width).

   Drag it: the list follows the pointer, and below halfway to its smallest
   wide size it snaps to the numbers only (list-width.js). Double-click it:
   the width the list starts with, as the editor's own sashes do. From the
   keyboard (it takes focus with Tab): Left / Right move it 16 pixels (64
   with Shift) - the way the arrow points, so in an RTL view, where the
   list is at the right, Left widens it - Home gives the numbers only, End
   the widest, Enter the numbers only and back.

   make(side, changed) builds it for the list column `side`; `changed()`
   lays the view out again after each move. update(fit) takes what
   list-width's fit() answered: its aria values and the cursor. */
window.__ccQTSash = window.__ccQTSash || (function () {
    var W = window.__ccQTWidth, P = window.__ccQTParts, STEP = 16, BIG = 64;

    function make(side, changed) {
        var sash = P.el("div", "cc-qt-sash"), drag = null, dom = window.__ccDom;
        sash.setAttribute("role", "separator");
        sash.setAttribute("aria-orientation", "vertical");
        sash.setAttribute("aria-label", "Resize the questions list");
        sash.setAttribute("aria-controls", side.id);
        sash.tabIndex = 0;

        function act(fn) { fn(); changed(); }

        /* How much wider the list gets for a pixel the strip moves right: the
           list is at the view's start, so at the right in an RTL view. */
        function outward() { return P.layout(side) === "rtl" ? -1 : 1; }

        sash.addEventListener("pointerdown", function (ev) {
            if (ev.button !== 0) return;
            ev.preventDefault();
            sash.setPointerCapture(ev.pointerId);
            drag = { x: ev.clientX, w: side.getBoundingClientRect().width, by: outward() };
            W.begin();
            dom.toggle(sash, "cc-qt-sash-on", true);
        });
        sash.addEventListener("pointermove", function (ev) {
            if (drag) act(function () { W.drag(window.__ccPlace.css(drag.w + drag.by * (ev.clientX - drag.x))); });
        });
        function end() {
            if (!drag) return;
            drag = null;
            dom.toggle(sash, "cc-qt-sash-on", false);
            W.save();
        }
        sash.addEventListener("pointerup", end);
        sash.addEventListener("lostpointercapture", end);
        sash.addEventListener("dblclick", function () { act(W.reset); });

        sash.addEventListener("keydown", function (ev) {
            var by = (ev.shiftKey ? BIG : STEP) * outward();
            var key = {
                ArrowLeft: function () { W.step(-by); },
                ArrowRight: function () { W.step(by); },
                Home: W.smallest,
                End: W.largest,
                Enter: W.toggle
            }[ev.key];
            if (!key) return;
            ev.preventDefault();
            act(key);
        });

        /* The cursor says which way it can still go, as the editor's does;
           with no room for a wide list there is nothing to resize. */
        function update(fit) {
            dom.setAttr(sash, "hidden", !fit.roomy);
            dom.setAttr(sash, "aria-valuenow", Math.round(fit.px));
            dom.setAttr(sash, "aria-valuemin", W.NARROW);
            dom.setAttr(sash, "aria-valuemax", Math.round(fit.max));
            dom.setAttr(sash, "aria-valuetext", fit.narrow ? "Numbers only" : Math.round(fit.px) + " pixels");
            dom.setAttr(sash, "data-end", fit.narrow ? "min" : fit.px >= fit.max ? "max" : null);
        }

        return { el: sash, update: update };
    }

    return { make: make };
})();
