/* What the star draws: the Starred tab beside Local and Cloud, and a star in
   a row's hover actions beside rename and archive. Both are built with the
   app's own element factory and class map, the ones its tabs and actions use,
   so they look and behave exactly like their neighbours.

   The glyph is drawn the way the app's own row icons are, measured off the
   live panel: a 16px grid, an outline of 1.25 with round joins. The pencil
   and the archive box span 2.625-13.375; a star's points leave most of its
   box empty, so it spans 2-14 to read as the same size. It carries their
   `data-icon="regular"` mark, so the app's icon rules size and stroke it the
   same; the attributes are what it falls back on when those rules are off.
   Filled means starred: the fill sits on the path, because those rules set
   the svg's (`fill: var(--icon-fill, none)`), and a path's own fill wins over
   what it would inherit. */
(function (S) {
    var STAR = "M8 2.294L9.669 6.306L14 6.653L10.7 9.48L11.708 13.706L8 11.441L4.292 13.706" +
        "L5.3 9.48L2 6.653L6.331 6.306Z";

    function icon(h, className, filled) {
        return h("svg", {
            viewBox: "0 0 16 16",
            "data-icon": "regular",
            "aria-hidden": "true",
            className: className,
            fill: "none",
            stroke: "currentColor",
            strokeWidth: 1.25,
            strokeLinecap: "round",
            strokeLinejoin: "round",
            children: h("path", { d: STAR, fill: filled ? "currentColor" : undefined })
        });
    }

    /* After the Cloud tab. */
    S.tab = function (h, css, tab, setTab) {
        if (!S.ready()) return null;
        var on = tab === S.TAB;
        return h("button", {
            className: css.tab + (on ? " " + css.tabActive : ""),
            "aria-pressed": on,
            onClick: function () { setTab(S.TAB); },
            children: [icon(h, css.tabIcon, false), "Starred"]
        }, "cc-starred-tab");
    };

    /* The star itself: a component of its own, so it follows the stars even
       where the row around it does not render again (view.js, S.useStars).
       It is an actions group of its own, just before the row's time and
       actions, so the app shows it on hover as it shows those; a filled star
       stays in view (star.css). Like those actions, an empty star is only
       drawn once the pointer or the focus has reached the row (`hovered`). */
    function Star(p) {
        S.useStars();
        var h = p.h, css = p.css, session = p.session;
        if (!S.ready()) return null;
        var on = S.has(session.sessionId.value);
        if (!on && !p.hovered) return null;
        function act(e) {
            e.stopPropagation();
            S.toggle(session);
        }
        var star = h("span", {
            role: "button",
            tabIndex: 0,
            className: css.actionButton + " cc-star",
            "aria-pressed": on,
            onClick: act,
            onKeyDown: function (e) {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                act(e);
            },
            title: on ? "Unstar session" : "Star session",
            "aria-describedby": p.describedBy,
            children: icon(h, css.actionIcon, on)
        });
        return h("span", { className: css.sessionActions + " cc-star-actions", children: star });
    }

    /* Beside a row's hover actions, before them; local sessions only. */
    S.button = function (h, css, session, describedBy, hovered) {
        var id = session && session.sessionId.value;
        if (!S.hooked() || !id || session.isRemote.value) return null;
        var props = { h: h, css: css, session: session, describedBy: describedBy, hovered: hovered };
        return h(Star, props, "cc-star");
    };
})(window.__ccStar);
