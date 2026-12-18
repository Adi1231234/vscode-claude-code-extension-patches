<script nonce="__NONCE__">/* MSGBIDI */(function () {
  /* Which way a rendered message should read.

     The app marks every markdown block unicode-bidi:plaintext, which makes the UA
     derive a base direction per block from its FIRST STRONG character and ignore
     the rtl patch's direction:rtl (see message-bidi.css for the full root cause).
     That heuristic is what the HTML standard calls "very crude" and reserves for
     text "whose direction is truly unknown" - here it is known, so we decide it
     once for the whole message and let every block inherit, which is what
     w3.org/International/questions/qa-html-dir prescribes for a document.

     The decision itself - counting words, the 0.4 RTL share, the per-block
     exception and the odd list item - is lib/js/ccBidi.js (__ccBidi.declare),
     shared with question-threads. This script finds the messages and keeps the
     verdict current as they stream in (observe.js). */

  var MD = ".{{root@codeBlockWrapper}}";   /* root_<hash> - one rendered message */
