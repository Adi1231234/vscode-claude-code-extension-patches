/* The overflow button, where the folded header items go.

   Rendered by the header itself, right before "+", with the app's own icon
   button (the component every header button uses, at their iconSize), so its
   size, hover, focus ring and tooltip are upstream's. It is rendered ALWAYS and
   fit.css keeps it out of the row until something folds: mounting it on demand
   would be a change in the row, and its ref is what starts the fitter.

   A click opens the shared menu (lib/js/ccMenu.js) with a row per folded item,
   in the order they stand in the header, each with the item's own glyph and
   name. Picking a row clicks the real button, so every control keeps the one
   handler it already has - Session history, Bookmarks and the files dialog all
   open as dialogs or panels of their own, none from the button's box. */
(function (fit) {
    function target(el) {
        return el.matches("button") ? el : el.querySelector("button");
    }

    function entry(it, head) {
        var btn = target(it.el), svg = it.el.querySelector("svg");
        return {
            label: btn.getAttribute("aria-label") || "",
            hint: it.hint ? it.hint(head) : "",
            icon: svg ? svg.cloneNode(true) : null,
            onPick: function () { btn.click(); }
        };
    }

    function entries(head) {
        return __ccHeadUnits.present(head).filter(function (it) {
            return !it.inner && it.el.hasAttribute("data-cc-out") && target(it.el);
        }).map(function (it) { return entry(it, head); });
    }

    function open(btn) {
        var head = fit.head(), list = head ? entries(head) : [];
        if (list.length) __ccMenu.toggle(btn, list);
    }

    /* h is the bundle's jsx factory, Btn its icon-button component. */
    fit.more = function (h, Btn) {
        return h("div", {
            className: "cc-hf-more",
            "data-cc": "",
            ref: fit.attach,
            children: h(Btn, {
                ariaLabel: "More actions",
                iconSize: 20,
                onClick: function (ev) { open(ev.currentTarget); },
                children: __ccDots(h)
            })
        });
    };
})(__ccHeadFit);
