/* The header button: the app's own icon button (__BUTTON__, the component its
   neighbours use, at their iconSize), so size, hover, focus ring and tooltip
   are upstream's, with the glyph of runtime/icon.js. Beside it, the number of
   questions waiting for the person (runtime/state.js writes it). The
   header's context is the panel's own, which the chat hands its markdown:
   the view's markdown gets it too (runtime/app-markdown.js). */
__JSX__("div", {
    id: "cc-qt",
    className: "cc-qt-btn",
    "data-cc": "",
    ref: function (node) { if (node) window.__ccQTMarkdown.context(__CONTEXT__); },
    children: [
        __JSX__(__BUTTON__, {
            key: "btn",
            ariaLabel: "Questions",
            iconSize: 20,
            onClick: function () { if (window.__ccQTView) window.__ccQTView.toggle(); },
            children: __JSX__("span", {
                className: "cc-qt-glyph",
                dangerouslySetInnerHTML: { __html: window.__ccQTIcon() }
            })
        }),
        __JSX__("span", {
            key: "count",
            id: "cc-qt-count",
            className: "cc-qt-count cc-qt-count-none",
            "aria-hidden": "true"
        })
    ]
}),
