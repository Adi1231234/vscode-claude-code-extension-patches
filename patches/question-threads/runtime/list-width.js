/* How wide the questions list is, as the person set it.

   Wide, it is `width` body pixels, between MIN and MAX; narrow, it shows the
   numbers only (NARROW). The person narrows it (collapsed), or the panel
   leaves too little room: the question beside it always keeps MAIN_MIN, so
   a list that would not fit at MIN goes narrow by itself, and comes back
   when the panel is wide again - the width set is kept, not changed. Both
   are kept in localStorage, so every panel and every conversation share
   them, and a reload keeps them.

   A drag below halfway between NARROW and MIN snaps it narrow, as the
   editor's own side bar snaps closed; dragging it out again opens it.

     fit(root, room)  applies it to the view for a panel `room` body pixels
                      wide: --cc-qt-list-w and data-list="wide" | "narrow";
                      answers { px, narrow, max, roomy } (roomy: a wide list fits)
     begin()          a drag starts
     drag(px)         the list dragged to px body pixels wide
     step(px)         wider by px (narrower when negative), from the keyboard
     toggle()         narrow <-> the width it had
     reset()          the width it starts with (a double-click)
     smallest() / largest()
     save()           keeps it (after a drag) */
window.__ccQTWidth = window.__ccQTWidth || (function () {
    var KEY = "cc-qt-list", NARROW = 48, MIN = 160, DEFAULT = 240, MAX = 520, MAIN_MIN = 260;
    var width = DEFAULT, collapsed = false, before = DEFAULT, last = { max: MAX, roomy: true };

    try {
        var kept = JSON.parse(localStorage.getItem(KEY) || "{}") || {};
        if (typeof kept.width === "number") width = clamp(kept.width, MIN, MAX);
        collapsed = kept.collapsed === true;
    } catch (e) {}

    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

    function save() {
        try { localStorage.setItem(KEY, JSON.stringify({ width: Math.round(width), collapsed: collapsed })); } catch (e) {}
    }

    function fit(root, room) {
        var max = Math.min(MAX, room - MAIN_MIN), roomy = max >= MIN;
        var narrow = collapsed || !roomy, px = narrow ? NARROW : clamp(width, MIN, max);
        var dom = window.__ccDom;
        dom.setStyle(root, "--cc-qt-list-w", px + "px");
        dom.setAttr(root, "data-list", narrow ? "narrow" : "wide");
        last = { px: px, narrow: narrow, max: roomy ? max : NARROW, roomy: roomy };
        return last;
    }

    /* No room for a wide list: what the person does then changes nothing.
       A drag that ends snapped keeps the width the list had when it began,
       so opening it again gives that back. */
    function drag(px) {
        if (!last.roomy) return;
        collapsed = px < (NARROW + MIN) / 2;
        width = collapsed ? before : clamp(px, MIN, last.max);
    }

    function begin() { before = width; }

    function step(px) {
        if (!last.roomy) return;
        if (collapsed) { if (px > 0) collapsed = false; }
        else if (width + px < MIN) collapsed = true;
        else width = clamp(width + px, MIN, last.max);
        save();
    }

    return {
        fit: fit,
        begin: begin,
        drag: drag,
        step: step,
        save: save,
        toggle: function () { if (last.roomy) { collapsed = !collapsed; save(); } },
        reset: function () { width = DEFAULT; collapsed = false; save(); },
        smallest: function () { if (last.roomy) { collapsed = true; save(); } },
        largest: function () { if (last.roomy) { collapsed = false; width = last.max; save(); } },
        NARROW: NARROW
    };
})();
