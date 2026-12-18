/* "Remind Claude": one chat message that asks Claude to use this view.

   The mod's guide (mod/hooks/guide.js) already tells every session to leave
   its questions here, yet a session can still ask in the chat; a message
   from the person in the chat brings it back, as typing it by hand did.
   button(say) builds the head's button; say(text) is how the head reports
   what came of the click (head.js), since the click leaves nothing else on
   screen. The message goes through the same send as an answer
   (deliver.js chat), so it never cancels a question waiting in the chat. */
window.__ccQTNudge = window.__ccQTNudge || (function () {
    var P = window.__ccQTParts, el = P.el;
    var LABEL = "Remind Claude", NAME = "Ask Claude in the chat to use the Questions view";
    var TEXT = "Please use the Questions view for everything you leave for me: " +
        "every decision, choice, offer of more work, placeholder or fact you need from me " +
        "goes there through QuestionAsk, one question per call, and in the chat refer to it in one short line. " +
        "If you already asked me anything in this conversation that I have not answered, ask it there now.";

    function button(say) {
        var b = P.glyph(P.button("cc-qt-ghost cc-qt-nudge", null, nudge), "nudge");
        b.appendChild(el("span", "cc-qt-label", LABEL));
        b.setAttribute("aria-label", NAME);

        function nudge() {
            b.disabled = true;
            window.__ccQTDeliver.chat(TEXT)
                .then(function () { say("Asked Claude to use the Questions view"); },
                    function (e) { say(e && e.message || String(e)); })
                .then(function () { b.disabled = false; });
        }

        return b;
    }

    return { button: button, TEXT: TEXT };
})();
