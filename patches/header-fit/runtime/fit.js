/* The header's fitter: which of its items are folded into the overflow menu,
   worked out again whenever the header may have changed width or content.

   The header is a plain flex row with no fitter of its own. Its icon buttons
   never shrink and the title shrinks to nothing first, so in a narrow panel
   the title went (measured at 214px) and then "+" and Session history ran out
   past the frame (160px), clipped by the panel. At zoom 1.34 all of that
   starts a third wider.

   It starts when the overflow button mounts (its ref is attach) and stops when
   it unmounts. A fit runs only from the ResizeObserver, which is called after
   the browser has laid the page out: every read is then free, and the writes
   come after all of them. A fit called anywhere else - from the ref, in the
   middle of the app's own render, or straight from a DOM observer - made the
   browser lay the whole panel out early, ten times while a panel opened
   (tools/perf, mount forcedInline 2 -> 12). So:
     - the header and every item in it are observed - the panel narrowing, the
       files size growing, created-files appearing - and observe() reports each
       new target once on its own, which runs the first fit;
     - what changes no size - a renamed title in a squeezed box, a button the
       app mounts - comes from the shared DOM observer (lib/js/ccWatch.js), and
       only observes the header afresh, so it too is reported after the next
       layout. Our own writes are attributes, which it does not observe.
   Only a real change is written (lib/js/ccDom.js); one that moves the items
   is reported by the observer in the same frame, and that fit finds nothing
   to do. */
var __ccHeadFit = window.__ccHeadFit = window.__ccHeadFit || (function () {
    var head = null, more = null, ro = null, unwatch = null, seen = [];

    function targets() {
        var out = [head];
        for (var i = 0; i < head.children.length; i++) out.push(head.children[i]);
        __ccHeadUnits.present(head).forEach(function (it) {
            if (out.indexOf(it.el) < 0) out.push(it.el);
        });
        return out;
    }

    /* Observe what is in the header now; re-subscribing only when that changed,
       since every observe() reports once on its own. */
    function sync() {
        var now = targets();
        var same = now.length === seen.length && now.every(function (el, i) { return el === seen[i]; });
        if (same) return;
        ro.disconnect();
        now.forEach(function (el) { ro.observe(el); });
        seen = now;
    }

    /* A change that may move no box: observing the header again makes the
       observer report it after the next layout, where the fit belongs. */
    function poke() {
        if (!head) return;
        ro.unobserve(head);
        ro.observe(head);
    }

    function fit() {
        if (!head || !head.isConnected) return;
        sync();
        var items = __ccHeadUnits.present(head);
        var k = __ccHeadRung(__ccHeadMeasure(head, more, items)), menu = false;
        for (var i = 0; i < items.length; i++) {
            if (i < k && !items[i].inner) menu = true;
            __ccDom.setAttr(items[i].el, "data-cc-out", i < k);
        }
        __ccDom.setAttr(more, "data-cc-in", menu);
    }

    function detach() {
        if (ro) ro.disconnect();
        if (unwatch) unwatch();
        head = more = ro = unwatch = null;
        seen = [];
    }

    /* The overflow button's ref: its box on mount, null on unmount. One stable
       function, so it is called only then. Nothing is read here: this runs in
       the middle of the app's render. */
    function attach(el) {
        if (el === more) return;
        detach();
        if (!el || !el.parentElement) return;
        more = el;
        head = el.parentElement;
        __ccDom.setAttr(el.firstElementChild, "aria-haspopup", "menu");
        ro = new ResizeObserver(fit);
        unwatch = __ccWatch.on(poke, { chars: true, scope: function () { return head; } });
        /* Its first report runs the first fit, which observes the rest. */
        ro.observe(head);
        seen = [head];
    }

    return { attach: attach, head: function () { return head; } };
})();
