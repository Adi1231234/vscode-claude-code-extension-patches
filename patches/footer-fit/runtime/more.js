/* The overflow button - where the folded buttons go.

   Rendered by the footer itself, from inside its own render, right before the
   send button, and rendered ALWAYS: fit.css shows it only while a fold rung is
   on the row. Mounting it on demand would be a childList change in the row,
   which the fitter answers by starting over from stage 0 - where nothing is
   folded, so it would unmount again, and so on.

   It is the twin of the app's "+" at the other end of the row: the same
   addButton addButtonSquare, opening the same menuPopup of menuItem rows
   (runtime/menu.js), all read off the app's own CSS-module map at runtime, so
   it follows whatever upstream does to its menu. data-cc-tail tells
   lib/js/ccRow.js that the buttons other patches place go in front of it. */
(function (fold) {
    /* h is the bundle's jsx factory, css the "+" module's class map. The three
       dots are the shared glyph (lib/js/ccDots.js), header-fit's too. */
    fold.more = function (h, css) {
        return h("div", {
            className: "cc-more",
            "data-cc-tail": "",
            children: h("button", {
                type: "button",
                className: css.addButton + " " + css.addButtonSquare,
                title: "More actions",
                "aria-label": "More actions",
                "aria-haspopup": "true",
                "aria-expanded": "false",
                onClick: function (ev) {
                    ev.preventDefault();
                    __ccFoldMenu.toggle(ev.currentTarget, css, ev.detail === 0);
                },
                children: __ccDots(h)
            })
        });
    };
})(__ccFold);
