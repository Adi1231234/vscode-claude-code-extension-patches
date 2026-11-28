/* LIVEUPDATE host hook - at the top of every chat surface's
   onDidReceiveMessage (Add-WebviewMessageHook). Every message notes its panel;
   a panel's answer to a reload is ours, so it stops here. */
if (globalThis.__ccLiveViews) {
    globalThis.__ccLiveViews.note(this, __WV__, __COMMS__);
    if (__MSG__ && __MSG__.type === "ccLiveReload") {
        globalThis.__ccLiveViews.reload(this, __WV__, __COMMS__, __MSG__);
        return;
    }
}
