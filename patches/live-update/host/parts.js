/* live-update, host: extension.js in two parts.

   The panel scripts the patches add are one run of <script> tags inside the
   HTML template getHtmlForWebview fills, and the patch wraps that run in an
   interpolation that asks globalThis.__ccLivePanel(nonce) first and falls back
   to the run itself, a template literal of its own (edits/template.js).
   Everything outside it is host code, loaded once when the
   extension host starts; the run inside it is only text the host hands each
   panel it builds. So a change inside it can reach a panel without a restart,
   and a change anywhere else cannot.

   The opening is spelled in two pieces here so this file, which sits in the
   same extension.js, never contains it. */
globalThis.__ccLiveParts = globalThis.__ccLiveParts || (function () {
    var crypto = require("crypto");
    var OPEN = "$" + "{globalThis.__ccLivePanel?.(";
    var TICK = String.fromCharCode(96);

    function hash(text) { return crypto.createHash("sha1").update(text).digest("hex"); }

    /* { nonce, region, panel, host }, or null when the wrap is not there. */
    function split(text) {
        var at = text.lastIndexOf(OPEN);
        if (at < 0) return null;
        var nameEnd = text.indexOf(")", at + OPEN.length);
        var nonce = text.slice(at + OPEN.length, nameEnd);
        if (!/^[\w$]+$/.test(nonce) || text.slice(nameEnd, nameEnd + 4) !== ")??" + TICK) return null;
        var start = nameEnd + 4, end = text.indexOf(TICK, start);
        if (end < 0 || text.charAt(end + 1) !== "}") return null;
        var region = text.slice(start, end);
        return {
            nonce: nonce,
            region: region,
            panel: hash(region),
            host: hash(text.slice(0, start) + text.slice(end))
        };
    }

    /* The run as the template evaluates it: a template literal whose one
       interpolation is the nonce (region.ps1 writes it only when that holds). */
    function compile(parts) {
        return new Function(parts.nonce, "return " + TICK + parts.region + TICK);
    }

    return { split: split, compile: compile };
})();
