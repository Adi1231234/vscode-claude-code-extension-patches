  /* ---------- How a run ended, and what the queue does about it ----------
     A run that ends refused by a usage limit (usage-limit.js) or cut by a lost
     connection (network-retry.js) ends like a finished one: busy falls, and
     the queue would send its next item into the same wall at once. So each
     run's end is read here first, and the queue is held - an item placed
     first, or a pause - before it can send.

     All on the run's end, like a stop from elsewhere (stop-pause.js): the busy
     callback is a microtask and the pass that would flush is a timer, so the
     queue is held before it can send. The first value after a switch of
     conversation is no run's end.

     Only a run whose own result was the 429 was refused: a local command
     ending while the limit still holds was not, and must neither move the
     continue nor park anything. Any other run is asked how it went (lib/js/
     ccReply.js): cut by the connection, stopped, or through. */
  var resumeRunMark = null;
  function watchRunEnds() {
    var S = sessionPush();   /* env-*.js */
    if (watchRunEnds.on || !S) return;
    watchRunEnds.on = 1;
    S.on("busy", function (busy, store, initial) {
      if (busy || initial) {
        runRefused = false;
        resumeRunMark = busy && !initial && window.__ccReply ? window.__ccReply.mark(store) : null;
        return;
      }
      var refused = runRefused, mark = resumeRunMark;
      var r = mark && window.__ccReply ? window.__ccReply.since(mark, store) : null;
      runRefused = false;
      resumeRunMark = null;
      if (refused) endedOnLimit();
      else if (r && !r.stopped && retryable(r.failure)) endedOffline(r.failure);   /* network-retry.js */
      else tookOver(r);
    });
  }

  function endedOnLimit() {
    if (limitForRefusal(Date.now()).type !== "five_hour") resumeOnPlay();
    else if (settingOn(RESUME_SETTING.reset.name)) resumeAtReset();
    else parkFor("on the " + limitText() + " (continue is off in Settings)");
  }

  /* A run of the person's own went through while the item waited - a prompt
     they sent, Send now, or the app's own Try again: they took over, and the
     item would only repeat them, so it goes. "Went through" is a model
     answering in that run (lib/js/ccReply.js), never an "allowed" frame: a
     side call on another model can come back allowed while the main one is
     refused - measured, a cheap call let through a second after the refusal
     dropped the continue. */
  function tookOver(r) {
    if (r && r.answered) connectionBack();   /* network-retry.js */
    var it = resumeItem();
    if (!it || isDue(it) || !r || !r.answered) return;
    Q.splice(Q.indexOf(it), 1);
    render();
    ccLog("queue", "a run went through before the waiting " + it.resume + " item was due - somebody took over, dropped it", "n=" + Q.length);
  }
