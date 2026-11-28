/* The glyph: a filled disc with a power symbol cut out of it, on the same 20x20
   box as its neighbours in the header (Session history's clock is a 1px ring
   between r=6.5 and r=7.5 around 10,10).

   Filled in every state, so the state's colour - green running, red stopped,
   amber starting (session-status.css) - covers the whole disc. A 1.2px outline
   coloured the same way was too thin to tell running from stopped at a glance.

   The disc is r=7.5, the clock's outer edge. The symbol is cut out with
   even-odd: the ring as a closed band with round ends, r 3.3-4.7 around
   10,10.55, open 40 degrees either side of the top, and the stem as a 1.4px
   capsule from y=5 to the centre. A real hole, so the button's own hover shows
   through it, and no id is needed.

   currentColor, so the colour comes from the state class on whatever holds it:
   the header button and the dialog's medallion both. No backslash anywhere
   (see lib/js/ccModal.js). */
(function (S) {
    var DISC = "M2.5 10 A7.5 7.5 0 1 1 17.5 10 A7.5 7.5 0 1 1 2.5 10 Z";
    var RING = "M13.021 6.95 A4.7 4.7 0 1 1 6.979 6.95 A0.7 0.7 0 0 1 7.879 8.022 " +
               "A3.3 3.3 0 1 0 12.121 8.022 A0.7 0.7 0 0 1 13.021 6.95 Z";
    var STEM = "M9.3 5 A0.7 0.7 0 0 1 10.7 5 V10 A0.7 0.7 0 0 1 9.3 10 Z";

    var MARKUP = "<svg width='20' height='20' viewBox='0 0 20 20' aria-hidden='true' style='display:block'>" +
        "<path fill='currentColor' fill-rule='evenodd' d='" + [DISC, RING, STEM].join(" ") + "'/></svg>";

    S.glyph = function () { return MARKUP; };
})(window.__ccStatus);
