/* live-update, host: the Claude panels of this window, and reloading them.

   Every message a chat surface receives passes hook.js, which notes the view,
   its provider and its comms object here - every panel sends one as it boots.

   A reload is asked of the panel, not done to it: the page first keeps its
   draft (panel/reload.js) and answers with what it shows - the session, the
   channel its Claude runs on, the draft's key. Only then is its html replaced,
   by panel-restart-button's own __ccReloadWebview, which rebuilds it the way
   it was first built. A panel that never answers runs code from before this
   patch, and is left as it is. */
globalThis.__ccLiveViews = globalThis.__ccLiveViews || (function () {
    var H = globalThis.__ccLiveHand, log = globalThis.__ccLiveLog;
    var all = new Map();   // webview -> { provider, view, comms }
    var known = new WeakSet();

    function note(provider, view, comms) {
        if (!view || !view.webview) return;
        var wv = view.webview, v = all.get(wv);
        if (!v) all.set(wv, v = { provider: provider, view: view, comms: comms });
        if (comms) v.comms = comms;
        if (known.has(view)) return;
        known.add(view);
        try { view.onDidDispose(function () { all.delete(wv); }); } catch (e) {}
    }

    /* Each comms object once: the panels' Claude processes hang off them. */
    function eachComms(fn) {
        var seen = new Set();
        all.forEach(function (v) { if (v.comms && !seen.has(v.comms)) { seen.add(v.comms); fn(v.comms); } });
    }

    /* To every panel; one promise each, settled once it was delivered. */
    function tellAll(type) {
        var out = [];
        all.forEach(function (v) {
            try { out.push(Promise.resolve(v.view.webview.postMessage({ type: type })).catch(function () {})); } catch (e) {}
        });
        return out;
    }

    function reloadAll(why) {
        log("reloading " + all.size + " panel(s): " + why);
        tellAll("ccLiveReload");
    }

    /* Before an extension host restart, which rebuilds every panel. */
    function stashAll() { return tellAll("ccLiveStash"); }

    /* The panel's answer: { sessionId, channelId, draft }. */
    function reload(provider, view, comms, msg) {
        if (!provider || typeof provider.__ccReloadWebview !== "function") {
            log("a panel asked to reload, but nothing here can (panel-restart-button is not installed)");
            return;
        }
        H.begin(comms, msg.channelId, msg.draft);
        if (!provider.__ccReloadWebview(view, msg.sessionId)) {
            H.cancel(comms);
            log("a panel asked to reload, but how it was built was never seen; it is left as it is");
        }
    }

    return { note: note, eachComms: eachComms, reloadAll: reloadAll, stashAll: stashAll, reload: reload };
})();
