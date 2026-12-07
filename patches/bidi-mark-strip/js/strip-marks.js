/* BIDIMARKS */
// ALM / LRM / RLM - implicit marks: they only resolve the direction of the
// neutrals next to them and cannot reorder a run, so drop them instead of
// printing them. Built from code points so this file stays pure ASCII.
// The receiver of the app's escaping .replace() drops them first
// (js/strip-call.js); the app's own class (overrides, embeddings, isolates)
// still gets escaped.
var __ccBidiMarks = new RegExp("[" + String.fromCharCode(0x61C, 0x200E, 0x200F) + "]", "g");
