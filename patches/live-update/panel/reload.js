  /* The host's two asks. ccLiveReload: this page is rebuilt with newer code,
     so keep the draft and say what this page shows - the session, the channel
     its Claude runs on, and the draft's key - for the host to keep that Claude
     running across the rebuild. ccLiveStash: every page is about to be rebuilt
     by an extension host restart, so only keep the draft. */
  window.addEventListener("message", function (ev) {
    var m = ev && ev.data;
    if (!m || (m.type !== "ccLiveReload" && m.type !== "ccLiveStash")) return;
    var s = window.__ccSession.store(), sid = sessionOf(s);
    if (m.type === "ccLiveStash") { if (sid) keepDraft("session:" + sid); return; }
    var conn = s && s.connection && s.connection.peek();
    if (!conn || typeof conn.send !== "function") return;
    var key = Math.random().toString(36).slice(2);
    keepDraft(key);
    conn.send({ type: "ccLiveReload", sessionId: sid, channelId: s.claudeChannelId, draft: key });
  });
})()</script>
