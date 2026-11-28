/* How the button looks, and its glyph: a power symbol on the same 20x20 box as
   its neighbours in the header (Session history's clock is a 1px ring between
   r=6.5 and r=7.5 around 10,10).

   Four looks, after the app's own status dots: on is its "enabled" dot (a
   filled disc in the success colour), off its "idle" (the secondary colour,
   which an icon button already wears), a crash its "failed" (the error colour),
   and starting the app's amber. So on and off differ in shape as well as in
   colour, and off reads as an idle button beside idle buttons.

   The outline: a 1.2px stroke, the weight the created-files icon uses, on a
   ring of r=6.5 around 10,10.5 that opens 40 degrees either side of the top,
   and a stem from y=3 down to the centre. Its extent, 3.5-16.5 by 3-17, is the
   clock's within half a pixel.

   The filled one: a disc of r=7.5, the clock's outer edge, with the symbol cut
   out of it (even-odd: the ring as a closed band with round ends, r 3.3-4.7
   around 10,10.55, and the stem as a 1.4px capsule), so the button's own hover
   shows through the cut and no id is needed.

   currentColor, so the colour comes from the look class on whatever holds it:
   the header button and the dialog's medallion both. No backslash anywhere
   (see lib/js/ccModal.js). */
(function (S) {
    var SVG = "<svg width='20' height='20' viewBox='0 0 20 20' fill='none' aria-hidden='true' style='display:block'>";

    var OUTLINE = [
        SVG,
        "<path d='M14.18 5.52 A6.5 6.5 0 1 1 5.82 5.52' stroke='currentColor' stroke-width='1.2' stroke-linecap='round'/>",
        "<path d='M10 3 V10' stroke='currentColor' stroke-width='1.2' stroke-linecap='round'/>",
        "</svg>"
    ].join("");

    var DISC = "M2.5 10 A7.5 7.5 0 1 1 17.5 10 A7.5 7.5 0 1 1 2.5 10 Z";
    var RING = "M13.021 6.95 A4.7 4.7 0 1 1 6.979 6.95 A0.7 0.7 0 0 1 7.879 8.022 " +
               "A3.3 3.3 0 1 0 12.121 8.022 A0.7 0.7 0 0 1 13.021 6.95 Z";
    var STEM = "M9.3 5 A0.7 0.7 0 0 1 10.7 5 V10 A0.7 0.7 0 0 1 9.3 10 Z";
    var FILLED = SVG + "<path fill='currentColor' fill-rule='evenodd' d='" + [DISC, RING, STEM].join(" ") + "'/></svg>";

    /* The state (up / starting / down), or "failed" for a down that left an
       error. */
    S.look = function (state, error) {
        return state === S.DOWN && error ? "failed" : state;
    };

    S.glyph = function (look) { return look === S.UP ? FILLED : OUTLINE; };
})(window.__ccStatus);
