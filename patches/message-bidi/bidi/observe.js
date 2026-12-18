
  /* The cache is the pair (text length we last measured, dir we last wrote):
     length alone would let a React re-render that strips our attribute go
     unnoticed, and comparing against the live attribute makes the pass
     self-healing. A settled chat therefore costs one string length per message. */
  function refresh(root) {
    if (!root.isConnected) return;       /* replaced before its frame came round */
    var len = root.textContent.length;
    if (root.__ccBidiLen === len && root.__ccBidiDir === root.dir) return;
    window.__ccBidi.declare(root);
    root.__ccBidiLen = len;
    root.__ccBidiDir = root.dir;
  }

  /* ---------- Re-asserting it as the chat changes ---------- */

  /* Only the message roots a mutation actually touched are rescanned. A reply
     streaming in fires a burst of mutations every frame while a long chat holds
     hundreds of messages that cannot have changed, so walking the whole document
     each time would be the one thing that makes this patch expensive.

     A record whose target is outside every message root is a message arriving
     (or leaving): only what it ADDED is new. Searching the target instead - the
     list container - marked every message in the transcript dirty each time one
     arrived, and every one of them then cost a full text read to prove it had
     not changed. */
  var dirty = new Set();
  var pending = false;

  function collect(records) {
    records.forEach(function (r) {
      var el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      if (!el) return;
      var md = el.closest(MD);
      if (md) { dirty.add(md); return; }                                      /* text streaming into a block */
      r.addedNodes.forEach(function (n) {                                     /* a whole message arrived */
        if (n.nodeType !== 1) return;
        if (n.matches(MD)) dirty.add(n);
        else if (n.firstElementChild) n.querySelectorAll(MD).forEach(function (m) { dirty.add(m); });
      });
    });
    if (!dirty.size || pending) return;
    pending = true;
    requestAnimationFrame(flush);
  }

  function flush() {
    pending = false;
    dirty.forEach(refresh);
    dirty.clear();
  }

  /* The shared observer (lib/js/ccWatch.js), with characterData: a streaming
     reply grows an existing text node in place, which childList alone would
     never report. Attributes are not observed by it at all - we write dir, and
     observing it would feed our own writes back. */
  window.__ccWatch.on(collect, { chars: true });

  document.querySelectorAll(MD).forEach(function (m) { dirty.add(m); });
  flush();
})()</script>
