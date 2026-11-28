/* How many of the header's items fold: the fewest, in fold order, that let
   the rest fit. Pure arithmetic over one read of the header (runtime/measure.js),
   so a given width always lands on the same answer, whichever way the panel
   was resized to it.

     m.avail  the header's content width
     m.base   everything that never folds - the title at its floor, the power
              button, the spacer, "+" - with the gaps between them
     m.more   the overflow button and its gap, paid once anything top folds
     m.units  the items in fold order, { w, top }: w is what the item takes in
              the row (its gap included when it has one), top that it goes into
              the menu when it folds - the files size is hidden, not listed

   When nothing short of folding everything fits, everything folds, and the
   title takes what is left, below its floor. */
var __ccHeadRung = window.__ccHeadRung = window.__ccHeadRung || function (m) {
    var rest = 0, menu = false, i;
    for (i = 0; i < m.units.length; i++) rest += m.units[i].w;
    for (var k = 0; k <= m.units.length; k++) {
        if (k > 0) {
            rest -= m.units[k - 1].w;
            menu = menu || m.units[k - 1].top;
        }
        /* Half a pixel for rounding: the widths are fractions at any zoom. */
        if (m.base + rest + (menu ? m.more : 0) <= m.avail + 0.5) return k;
    }
    return m.units.length;
};
