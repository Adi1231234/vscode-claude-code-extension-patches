/* Which way a text reads, decided once for the whole message - never per line,
   never with a bidi control character (patches/message-bidi/README.md has the
   standards and the measurements behind it).

   The count is over WORDS, and a word is RTL when its first strong character is
   (so "he-benchmark" is a Hebrew word, not nine Latin letters), with the RTL
   share compared against 0.4 rather than a half. Both details are lifted from
   goog.i18n.bidi.estimateDirection: an RTL text nearly always carries Latin
   terminology, while the reverse is rare, so a symmetric vote is biased
   against RTL from the start.

     of(text)              "rtl" | "ltr", or "" when no word is strongly either
     textOf(el)            el's text minus code spans and blocks
     declare(root, blocks) writes the verdict as root's dir, and on a block (of
                           `blocks`, default the markdown ones) only where it
                           carries the other script and none of the message's;
                           answers the verdict

   Used by patches/message-bidi (the chat's messages) and question-threads. */
window.__ccBidi = window.__ccBidi || (function () {
  var BLOCKS = "p,li,h1,h2,h3,h4,h5,h6,blockquote,td,th";
  var SKIP = "code,pre";   /* terminology, and drawn LTR anyway */
  var RTL_SHARE = 0.4;

  /* Strong direction of one code point: -1 RTL, 1 LTR, 0 weak/neutral. */
  function strength(c) {
    if (c >= 0x0590 && c <= 0x08FF) return -1;   /* Hebrew, Arabic, Syriac, Thaana, NKo, Samaritan */
    if (c >= 0xFB1D && c <= 0xFDFF) return -1;   /* Hebrew + Arabic presentation forms A */
    if (c >= 0xFE70 && c <= 0xFEFC) return -1;   /* Arabic presentation forms B */
    if (c >= 0x0041 && c <= 0x005A) return 1;    /* A-Z */
    if (c >= 0x0061 && c <= 0x007A) return 1;    /* a-z */
    if (c >= 0x00C0 && c <= 0x02AF) return 1;    /* Latin-1 supplement + Latin extended */
    if (c >= 0x0370 && c <= 0x058F) return 1;    /* Greek, Cyrillic, Armenian */
    return 0;
  }

  /* Inline markup splits a word across text nodes ("he-" in the paragraph,
     "benchmark" inside <strong>), so the pieces are joined with nothing between
     them: only whitespace separates words. */
  function textOf(el) {
    var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out = "", node;
    while ((node = walk.nextNode())) {
      if (node.parentElement && node.parentElement.closest(SKIP)) continue;
      out += node.nodeValue;
    }
    return out;
  }

  /* One word: RTL if its first strong character is, LTR if it holds any Latin
     letter at all, else not counted - a number or a URL must not carry the vote. */
  function tally(word, counts) {
    if (word.slice(0, 4) === "http") return;
    var first = 0, hasLtr = false;
    for (var i = 0; i < word.length; i++) {
      var s = strength(word.charCodeAt(i));
      if (!s) continue;
      if (!first) first = s;
      if (s > 0) hasLtr = true;
    }
    if (first < 0) { counts.rtl++; counts.total++; return; }
    if (hasLtr) counts.total++;
  }

  function count(text, counts) {
    var word = "";
    for (var i = 0; i < text.length; i++) {
      if (text.charCodeAt(i) <= 32) {
        if (word) { tally(word, counts); word = ""; }
        continue;
      }
      word += text.charAt(i);
    }
    if (word) tally(word, counts);
  }

  function verdict(counts) {
    if (!counts.total) return "";
    return counts.rtl / counts.total > RTL_SHARE ? "rtl" : "ltr";
  }

  function of(text) {
    var counts = { rtl: 0, total: 0 };
    count(String(text || ""), counts);
    return verdict(counts);
  }

  function holds(text, dir) {
    var want = dir === "rtl" ? -1 : 1;
    for (var i = 0; i < text.length; i++) if (strength(text.charCodeAt(i)) === want) return true;
    return false;
  }

  /* Where one block reads relative to its message: "" to inherit, or the other
     direction when it carries only the other script (an English path inside a
     Hebrew answer). A block with no strong letter inherits: a row of numbers
     must not default to LTR (w3.org/TR/string-meta). */
  function override(text, dir) {
    if (holds(text, dir)) return "";
    var other = dir === "rtl" ? "ltr" : "rtl";
    return holds(text, other) ? other : "";
  }

  /* An item that reads the other way would hang its marker off the far side of
     the message, where an overflow clips it: it gets __ccBidiOdd, and the
     patch's stylesheet draws that marker inline. The list itself is left alone. */
  function markOddItems(list, dir) {
    for (var el = list.firstElementChild; el; el = el.nextElementSibling) {
      window.__ccDom.toggle(el, "__ccBidiOdd", !!override(textOf(el), dir));
    }
  }

  /* Only a block that holds no other block is counted, or a list item would be
     counted again through the paragraph inside it. A message with no strongly
     directional word is left alone. */
  function declare(root, blocks) {
    var sel = blocks || BLOCKS, leaves = [], texts = [], counts = { rtl: 0, total: 0 }, i;
    root.querySelectorAll(sel).forEach(function (el) { if (!el.querySelector(sel)) leaves.push(el); });
    for (i = 0; i < leaves.length; i++) {
      texts[i] = textOf(leaves[i]);
      count(texts[i], counts);
    }
    var dir = verdict(counts);
    if (!dir) return "";
    window.__ccDom.setAttr(root, "dir", dir);
    for (i = 0; i < leaves.length; i++) window.__ccDom.setAttr(leaves[i], "dir", override(texts[i], dir) || null);
    root.querySelectorAll("ul,ol").forEach(function (list) { markOddItems(list, dir); });
    return dir;
  }

  return { of: of, textOf: textOf, declare: declare };
})();
