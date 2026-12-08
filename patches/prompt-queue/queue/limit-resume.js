  /* ---------- After a usage limit: a continue, at the reset or on Play ----------
     When a run ends refused (usage-limit.js), the queue must not send into the
     limit, and the task the limit cut should be the first thing to carry on.
     So a "continue" goes at the front of the lane - one item, of one of two
     kinds (it.resume):

     - "reset": the session (five-hour) limit, with "Continue after the session
       limit" on in Settings (the default). Timed for a minute past the reset
       and holding everything behind it: the at-time gate schedule-order.js
       already runs, so the queue's own clock sends it, the cut task picks up
       where it stopped, and the rest follow one per turn.
     - "play": any other limit (weekly, a model's weekly, one the CLI did not
       name). A weekly reset can be days away, so nothing goes by itself: the
       queue parks, and when the person presses Play the continue goes first.

     Either way it happens with an empty queue too - a task typed by hand is
     cut just the same - and the continue is an ordinary row (moved, edited,
     rescheduled or deleted like any other) marked with where it came from.
     With the setting off, the session limit only parks the queue, as a Stop
     does, and adds nothing.

     The item, its setting and its veto are shared with a lost connection
     (network-retry.js, kinds "network" and "netplay"); which one a run's end
     calls for is decided in run-end.js. */
  var RESUME_TEXT = "continue";
  var RESUME_AFTER_MS = 60000;   /* past the reset, so "continue" does not race it */

  /* The switch in Settings that lets each kind go by itself. */
  var RESUME_SETTING = {
    reset: { name: "resumeAfterLimit", label: "continue after the session limit" },
    network: { name: "retryAfterNetwork", label: "try again after a lost connection" }
  };

  /* Read when it is needed, from the settings dialog's store (panel-settings
     exports it). Without that patch there is no switch to turn it off, so it
     is on - the default the switch has too. */
  function settingOn(name) {
    try {
      var s = window.__ccSettings;
      return s && typeof s.get === "function" ? s.get(name) !== false : true;
    } catch (e) {
      return true;
    }
  }

  function resumeItem() {
    for (var k = 0; k < Q.length; k++) if (Q[k].resume) return Q[k];
    return null;
  }

  /* One such item at most, of any kind: a second refusal re-uses it. Says
     whether anything of the person's own was waiting besides it. */
  function placeResume(kind, text) {
    var it = resumeItem();
    var theirs = Q.some(function (x) { return !x.resume && !isParked(x); });
    if (!it) {
      it = { id: ++idc, text: text || RESUME_TEXT, files: [] };
      var lane = laneItems();
      Q.splice(lane.length ? Q.indexOf(lane[0]) : Q.length, 0, it);
    }
    it.resume = kind;
    return { it: it, theirs: theirs };
  }

  /* Timed and holding the lane. If nothing of the person's was waiting, a
     pause has nothing to hold and is lifted, or the item would sit behind it;
     a pause over their own items stays theirs. */
  function placeTimed(kind, text, at) {
    var p = placeResume(kind, text);
    if (!p.theirs) paused = false;
    setSchedule(p.it, "time", at, 0, true);   /* renders */
    return p.it;
  }

  /* First in line, behind a pause: goes when the person presses Play. */
  function placeOnPlay(kind, text) {
    var p = placeResume(kind, text);
    paused = true;
    setSchedule(p.it, "queue");   /* renders */
    return p.it;
  }

  function resumeAtReset() {
    var it = placeTimed("reset", RESUME_TEXT, limit.until + RESUME_AFTER_MS);
    ccLog("queue", "the turn ended on the " + limitText() + " - continue at " + fmtClock(it.at), "n=" + Q.length);
  }

  function resumeOnPlay() {
    placeOnPlay("play", RESUME_TEXT);
    ccLog("queue", "the turn ended on the " + limitText() + " - queue parked, continue first on play", "n=" + Q.length);
  }

  /* Without its item: holds the queue as a Stop does. */
  function parkFor(why) {
    if (paused || !Q.length) return;
    paused = true;
    render();
    ccLog("queue", "the turn ended " + why + " - queue parked", "n=" + Q.length);
  }

  /* Asked by flush just before it sends: may this item go? While a "reset"
     continue waits and the limit still holds, nothing goes - the lane is
     already behind the continue, but a floating scheduled item is not, and
     would only be refused. From the reset on it may go (it is committed to its
     moment, not to the order; measured: it went at the reset, ahead of the
     continue's minute, and was answered). A continue the person parked holds
     nothing, and a "play" one waits behind the pause, which holds it all. */
  function holdForResume(it) {
    if (!it) return false;
    if (it.resume) return vetoResume(it);
    var r = resumeItem();
    return !!r && r.resume === "reset" && !isParked(r) && !isDue(r) && limitInForce(Date.now());
  }

  /* Its switch turned off in Settings after it was placed: the item goes, and
     the queue parks as it would have without the setting. */
  function vetoResume(it) {
    var s = RESUME_SETTING[it.resume];
    if (!s || settingOn(s.name)) return false;
    Q.splice(Q.indexOf(it), 1);
    if (Q.some(function (x) { return !isParked(x); })) paused = true;
    render();
    ccLog("queue", s.label + " is off in Settings - dropped it", "n=" + Q.length);
    return true;
  }
