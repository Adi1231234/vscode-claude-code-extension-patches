  /* The host's two asks. ccLiveReload: this page is rebuilt with newer code,
     so keep the draft and say what this page shows - the session, the channel
     its Claude runs on, and the draft's key - for the host to keep that Claude
     running across the rebuild. A page still booting (a second change, close
     behind the first) answers once it shows a conversation, and a page answers
     once: it is replaced after that. ccLiveStash: every page is about to be
     rebuilt by an extension host restart, so only keep the draft. */
  var asked = false;
  window.addEventListener("message", function (ev) {
    var m = ev && ev.data;
    if (!m || (m.type !== "ccLiveReload" && m.type !== "ccLiveStash")) return;
    if (m.type === "ccLiveStash") { keepDraft(sessionKey(window.__ccSession.store())); return; }
    if (asked) return;
    asked = true;
    whenShown(function (s, conn) {
      if (typeof conn.send !== "function") return;
      var key = Math.random().toString(36).slice(2);
      keepDraft(key);
      conn.send({ type: "ccLiveReload", sessionId: sessionOf(s), channelId: s.claudeChannelId, draft: key });
    });
  });
})()</script>
