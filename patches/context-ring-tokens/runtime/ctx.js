/* CTXTOKENS */
/* The context ring's token count: "243k / 267k" beside the ring, and the exact
   numbers in its tooltip.

   The footer's ring component is handed __ccTokens = { used, full } by its
   parent (sites/pass.js): used is the conversation's tokens and full is where
   the ring reads 100% - the auto-compact point when the CLI has reported one,
   else the context window less the output reserve. Both are the very numbers
   the app divides to draw the ring, so the label and the ring always agree.

   The label is plain text in the ring's own button, so a click on it compacts
   and a hover shows the tooltip, as on the ring. Its width can change (243k ->
   1.2M), so it is not marked fixed-width: the footer has to re-fit when it does
   (CLAUDE.md, the footer contract). */
window.__ccCtx = window.__ccCtx || (function () {
    /* The app's own short form of a token count, as its other token labels use. */
    function short(n) {
        if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
        if (n >= 1000) return Math.round(n / 1000) + "k";
        return String(n);
    }

    function known(t) {
        return !!t && typeof t.used === "number" && t.full > 0;
    }

    function label(h, t) {
        if (!known(t)) return null;
        return h("span", { className: "cc-ctx-label", children: short(t.used) + " / " + short(t.full) });
    }

    /* left is the app's own "percent remaining", already computed for its line. */
    function tip(t, left) {
        var pct = Math.round(left);
        if (!known(t)) return pct + "% of context remaining until auto-compact.";
        return t.used.toLocaleString("en-US") + " tokens in this conversation. Auto-compact at " +
            t.full.toLocaleString("en-US") + " (" + pct + "% left).";
    }

    return { label: label, tip: tip };
})();
