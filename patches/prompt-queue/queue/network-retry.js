  /* ---------- After a lost connection: Try again, by itself ----------
     When Claude cannot reach the API ("Can't reach the API server - check your
     internet or DNS (ENOTFOUND)"), the CLI has already tried again on its own
     (10 attempts by default in 2.1.337) and gives the run up. The panel then offers its
     own "Try again" button on the error row, and nothing happens until
     someone presses it - and the queue sent its next item into the same dead
     connection at once.

     Now the run's end (run-end.js) puts that button's message first in the
     lane, timed, holding the rest: after 30 s, then 1, 2 and every 5 minutes,
     and at once if the browser reports the network back. What is sent is the
     app's own text, found in the bundle (sites.mjs), exactly what the button
     would have sent. It keeps trying every 5 minutes for NET_GIVE_UP_MS (24
     hours) from the first loss; past that it stops trying by itself and waits
     for Play, first in line, as after a weekly limit. A run that goes through
     ends the outage, and the next loss starts over at 30 s.

     Which failures: the app's own test for showing Try again - the CLI's
     api_error one of NET_ERRORS, or, with no api_error, a server error or an
     overload. "Try again after a lost connection" in Settings (on by default)
     turns it off; then the queue only parks, as after a Stop. A surface with
     no such button (TRY_AGAIN_TEXT null, env-*.js) keeps the old behaviour. */
  var NET_ERRORS = ["no_response", "connection_failed", "request_timeout", "stream_idle_timeout", "computer_slept"];
  var NET_WAITS_MS = [30000, 60000, 120000, 300000];
  var NET_GIVE_UP_MS = 24 * 3600000;
  var netTries = 0, netSince = 0;   /* this outage: tries so far, and when it began */

  function retryable(f) {
    if (!f || !TRY_AGAIN_TEXT) return false;
    if (f.apiError === undefined || f.apiError === null) return f.error === "server_error" || f.error === "overloaded";
    return NET_ERRORS.indexOf(f.apiError) >= 0;
  }

  function endedOffline(f) {
    var why = "on a lost connection (" + (f.apiError || f.error) + ")";
    if (!settingOn(RESUME_SETTING.network.name)) {
      parkFor(why + " (try again is off in Settings)");
      return;
    }
    var now = Date.now();
    if (!netSince) netSince = now;
    netTries++;
    if (now - netSince >= NET_GIVE_UP_MS) {
      placeOnPlay("netplay", TRY_AGAIN_TEXT);
      ccLog("queue", "the turn ended " + why + ", still after 24 hours and " + netTries + " tries - queue parked, try again first on play", "n=" + Q.length);
      return;
    }
    var wait = NET_WAITS_MS[Math.min(netTries, NET_WAITS_MS.length) - 1];
    var it = placeTimed("network", TRY_AGAIN_TEXT, now + wait);
    listenOnline();
    ccLog("queue", "the turn ended " + why + " - try " + netTries + " at " + fmtClock(it.at), "n=" + Q.length);
  }

  /* A model answered: the connection is back, and the next loss starts over. */
  function connectionBack() { netTries = 0; netSince = 0; }

  /* The browser's own word that the network came back - a push, and only a
     hint: it fires on a change of adapter, never for DNS coming back on the
     same one, which is what the timer is for. */
  function listenOnline() {
    if (listenOnline.on) return;
    listenOnline.on = 1;
    window.addEventListener("online", function () {
      var it = resumeItem();
      if (!it || it.resume !== "network" || isParked(it) || isDue(it)) return;
      setSchedule(it, "time", Date.now() + 1000, 0, true);
      ccLog("queue", "the network is back - trying again now", "n=" + Q.length);
    });
  }
