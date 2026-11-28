/* Shared webview runtime: the "More actions" glyph, three dots, for an overflow
   button the app renders from inside its own component (footer-fit's in the
   composer footer, header-fit's in the panel header).

   Drawn on the panel's own icon signature: a 20-unit box, the glyph spanning
   4.4 to 15.6 like the "/" and the settings gear. currentColor, so it follows
   the button's colour and hover. h is the bundle's jsx factory, captured by the
   patch that calls this. */
window.__ccDots = window.__ccDots || (function () {
    var DOTS = "M6.6 10A1.1 1.1 0 1 1 4.4 10A1.1 1.1 0 1 1 6.6 10Z" +
        "M11.1 10A1.1 1.1 0 1 1 8.9 10A1.1 1.1 0 1 1 11.1 10Z" +
        "M15.6 10A1.1 1.1 0 1 1 13.4 10A1.1 1.1 0 1 1 15.6 10Z";

    return function (h) {
        return h("svg", {
            width: "20", height: "20", viewBox: "0 0 20 20", fill: "none",
            xmlns: "http://www.w3.org/2000/svg", style: { display: "block" },
            children: h("path", { d: DOTS, fill: "currentColor" })
        });
    };
})();
