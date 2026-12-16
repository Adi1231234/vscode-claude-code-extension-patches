/* Moving from one question to another, in the list's order (list.js): the
   one above or below (Alt+Up / Alt+Down anywhere in the view, view.js), and
   the next one waiting for the person's answer (chat.js's "Next" button) -
   so answering several in a row is one key or click each, never a hunt.

   step(state, id, by) is the question `by` rows from id, round the end;
   waiting(state, id) is { next, count }: the first question after id that
   waits for the person (round the end), and how many others wait. */
window.__ccQTNav = window.__ccQTNav || (function () {
    function ids(s) { return window.__ccQTList.order(s); }

    function step(s, id, by) {
        var all = ids(s), at = all.indexOf(id);
        if (!all.length) return null;
        return all[((at < 0 ? 0 : at + by) % all.length + all.length) % all.length];
    }

    function waiting(s, id) {
        var all = ids(s), at = all.indexOf(id), state = {};
        s.threads.forEach(function (t) { state[t.id] = t.state; });
        var after = all.slice(at + 1).concat(all.slice(0, at + 1)).filter(function (x) { return x !== id && state[x] === "adi"; });
        return { next: after[0] || null, count: after.length };
    }

    return { step: step, waiting: waiting };
})();
