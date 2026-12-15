/* The header's items that fold, in the order they fold: the first one goes as
   soon as the row runs out of room, the last one last. The power button
   (session-status), "+" (New session) and the title never fold - they are what
   the header is for.

   The app renders every one of these, ours included, so nothing of ours can be
   put on them as a prop: the app's buttons are found by their aria-label, and
   created-files' and question-threads' by the ids they render with. One that
   is not in the header, or is display:none (created-files with nothing to
   show), is not an item.

   The size beside the files icon is "inner": it is hidden on its own first, its
   icon staying, and never gets a row of its own in the menu - once the files
   icon folds too, its row carries the size as a hint. */
window.__ccHeadUnits = window.__ccHeadUnits || (function () {
    function labelled(name) {
        return function (head) {
            return head.querySelector(':scope > [aria-label="' + name + '"]');
        };
    }

    function byId(id) {
        return function (head) {
            var el = head.ownerDocument.getElementById(id);
            return el && head.contains(el) ? el : null;
        };
    }

    function sizeText(head) {
        var el = byId("cc-cf-size")(head);
        return el ? el.textContent : "";
    }

    /* The questions waiting for the person, beside the Questions icon. */
    function countText(head) {
        var el = byId("cc-qt-count")(head);
        return el && el.textContent ? el.textContent + " waiting" : "";
    }

    var LIST = [
        { find: byId("cc-cf-size"), inner: true },
        { find: labelled("Bookmarks") },
        { find: byId("cc-cf"), hint: sizeText },
        { find: labelled("Restart Claude") },
        { find: byId("cc-qt"), hint: countText },
        { find: labelled("Session history") }
    ];

    /* The items in the header now, in fold order: { el, inner, hint }. */
    function present(head) {
        var out = [];
        for (var i = 0; i < LIST.length; i++) {
            var el = LIST[i].find(head);
            if (el && el.getClientRects().length) {
                out.push({ el: el, inner: !!LIST[i].inner, hint: LIST[i].hint || null });
            }
        }
        return out;
    }

    return { present: present };
})();
