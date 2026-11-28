  /* fn(store, connection) once, for the first conversation this page shows
     with its connection set: at once on a page that is up, later on one still
     booting. The store is bound as the composer appears (lib/js/ccSession.js);
     its connection can come after. */
  function whenShown(fn) {
    var s = window.__ccSession.store(), conn = s && s.connection && s.connection.peek();
    if (conn) { fn(s, conn); return; }
    var done = false, stop = null;
    stop = window.__ccSession.on("connection", function (c, st) {
      if (done || !c) return;
      done = true;
      if (stop) stop();
      fn(st, c);
    });
  }
