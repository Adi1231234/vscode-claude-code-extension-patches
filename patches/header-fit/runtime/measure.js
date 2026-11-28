/* One read of the header, for runtime/rung.js.

   Widths come off rects, in viewport pixels, and every stylesheet length (the
   gap, the padding, the title's font size) is turned into viewport pixels with
   the panel's zoom (lib/js/ccPlace.js): under patches/zoom the two differ, and
   a sum of both is off by the zoom factor.

   A folded item keeps its box - out of flow and invisible (fit.css) - so every
   item reads the same folded or not, and the answer does not depend on the
   last one. Only reads: it runs from the ResizeObserver, after the layout, so
   none of them makes the browser lay the panel out again (fit.js). */
var __ccHeadMeasure = window.__ccHeadMeasure || (function () {
    /* The title keeps at least this much of itself before any item stays in
       the row at its cost: about a dozen characters. A shorter title keeps its
       own width. */
    var FLOOR_EM = 8;

    function px(v) { return parseFloat(v) || 0; }

    function width(el) { return el.getBoundingClientRect().width; }

    /* The title's own width while the row squeezes it: its box, plus what each
       clipping element in it hides of its own content (the ellipsized text,
       then the button's padding and glyph once that is gone too), up to its
       max-width. Each clipping level hides content the one above it cannot
       see, so the sum counts nothing twice. Measured against the title let
       loose (flex-shrink: 0) in the lab, at zoom 1 and 1.34, from not
       squeezed down to a 0px box: within a pixel every time. */
    function natural(title, cs, k) {
        var w = width(title), all = [title].concat([].slice.call(title.querySelectorAll("*")));
        for (var i = 0; i < all.length; i++) {
            if (getComputedStyle(all[i]).overflowX === "visible") continue;
            w += Math.max(0, all[i].scrollWidth - all[i].clientWidth) * k;
        }
        var max = px(cs.maxWidth);
        return max ? Math.min(w, max * k) : w;
    }

    /* What never folds: every other child in flow, the title up to its floor,
       with the gaps between them. A child that grows (the header's spacer)
       takes whatever is free, the room a folded item left included, so its
       box is counted at its minimum: read as it stood, a short title kept its
       folded items folded (78px of spacer at a 400px panel), and a width
       depended on the way the panel came to it. */
    function base(head, skip, gap, k) {
        var sum = 0, n = 0;
        for (var i = 0; i < head.children.length; i++) {
            var c = head.children[i];
            if (skip.indexOf(c) >= 0 || !c.getClientRects().length) continue;
            var cs = getComputedStyle(c);
            if (cs.position === "absolute" || cs.position === "fixed") continue;
            var w = px(cs.flexGrow) > 0 ? px(cs.minWidth) * k : width(c);
            if (c.classList.contains("{{titleGroup}}")) w = Math.min(natural(c, cs, k), FLOOR_EM * px(cs.fontSize) * k);
            sum += w;
            n++;
        }
        return sum + Math.max(0, n - 1) * gap;
    }

    /* An inner item takes its own box and margin; a top item its box and a
       gap, less any inner item of it that is still in the row. */
    function units(items, gap, k) {
        var own = items.map(function (it) {
            return it.inner ? width(it.el) + px(getComputedStyle(it.el).marginInlineStart) * k : 0;
        });
        return items.map(function (it, i) {
            if (it.inner) return { w: own[i], top: false };
            var w = width(it.el) + gap;
            for (var j = 0; j < items.length; j++) {
                var x = items[j];
                if (x.inner && !x.el.hasAttribute("data-cc-out") && it.el.contains(x.el)) w -= own[j];
            }
            return { w: w, top: true };
        });
    }

    /* head: the header; more: the overflow button's box; items: runtime/units.js. */
    return function (head, more, items) {
        var k = window.__ccPlace.scale(), cs = getComputedStyle(head);
        var gap = px(cs.columnGap) * k;
        var pad = px(cs.paddingLeft) + px(cs.paddingRight) + px(cs.borderLeftWidth) + px(cs.borderRightWidth);
        var skip = items.map(function (it) { return it.el; }).concat([more]);
        return {
            avail: width(head) - pad * k,
            base: base(head, skip, gap, k),
            more: width(more) + gap,
            units: units(items, gap, k)
        };
    };
})();
