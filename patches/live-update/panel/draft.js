  /* The draft lives in the app's store only, so a rebuilt page starts with an
     empty box. It goes through localStorage, which every panel of the window
     shares: under a key the host hands the new page back (its init_response,
     host/handover.js) when one panel reloads, or under the session's id before
     an extension host restart, when no key can travel. Read once and removed;
     an old one is ignored, and removed by the next page that boots (a page
     closed before it came back leaves one). Written the way the queue writes
     the composer: the text, then the input event the app listens for. */
  var DRAFT = "cc-live-draft:", FRESH_MS = 120000;

  function box() { return window.__ccInput ? window.__ccInput() : null; }

  function keepDraft(key) {
    var el = box(), text = el ? el.textContent || "" : "";
    if (!key || !text.trim()) return;
    try { localStorage.setItem(DRAFT + key, JSON.stringify({ text: text, at: Date.now() })); } catch (e) {}
  }

  function read(raw) {
    try {
      var d = JSON.parse(raw);
      return d && typeof d.text === "string" && Date.now() - d.at < FRESH_MS ? d.text : null;
    } catch (e) { return null; }
  }

  function takeDraft(key) {
    if (!key) return null;
    try {
      var raw = localStorage.getItem(DRAFT + key);
      if (raw === null) return null;
      localStorage.removeItem(DRAFT + key);
      return read(raw);
    } catch (e) { return null; }
  }

  /* Only the old ones: a fresh one may be another panel's, on its way back. */
  function dropOld() {
    try {
      var keys = [];
      for (var i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
      keys.forEach(function (k) {
        if (k && k.indexOf(DRAFT) === 0 && read(localStorage.getItem(k)) === null) localStorage.removeItem(k);
      });
    } catch (e) {}
  }

  function sessionOf(s) { return s && s.sessionId && s.sessionId.peek(); }

  /* The key a draft is kept under before an extension host restart. */
  function sessionKey(s) { var sid = sessionOf(s); return sid ? "session:" + sid : null; }

  /* Both keys are read, so neither is left behind. */
  function putBack(s, conn) {
    var live = conn.__ccLive;
    var mine = takeDraft(live && live.draft), saved = takeDraft(sessionKey(s));
    var text = mine || saved, el = box();
    if (!text || !el || (el.textContent || "").trim()) return;
    el.textContent = text;
    el.dispatchEvent(new InputEvent("input", { bubbles: true }));
  }

  /* Into the first conversation this page shows, once its connection has the
     host's init answer: the reload's key comes in that answer
     (edits/started.js). */
  dropOld();
  whenShown(function (s, conn) {
    Promise.resolve(conn.opened).then(function () { putBack(s, conn); }, function () {});
  });
