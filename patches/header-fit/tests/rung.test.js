/* The fold decision, without a browser.
 *     node patches/header-fit/tests/rung.test.js
 * The layout itself is checked in tools/lab (see the README's Verified section);
 * this pins the arithmetic that drives it. Widths are the lab's at zoom 1:
 * 28px icon buttons, 4px gaps, a 42px files size. */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const file = path.resolve(__dirname, "..", "runtime", "rung.js");
const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
const rung = ctx.__ccHeadRung;

let passed = 0, failed = 0;
function eq(got, want, msg) {
  if (got === want) passed++;
  else { failed++; console.log("  FAIL " + msg + ": got " + got + ", want " + want); }
}

const GAP = 4, BTN = 28;
/* The size, then Bookmarks, files, Restart, Session history. */
const units = [
  { w: 44, top: false },
  { w: BTN + GAP, top: true },
  { w: BTN + GAP, top: true },
  { w: BTN + GAP, top: true },
  { w: BTN + GAP, top: true },
];
/* Title floor 104 + spacer 0 + power 28 + "+" 28, four gaps between them. */
const base = 104 + 0 + BTN + BTN + 3 * GAP;
const more = BTN + GAP;
const all = base + units.reduce((s, u) => s + u.w, 0);
const m = (avail) => ({ avail, base, more, units });

eq(rung(m(all)), 0, "everything fits exactly: nothing folds");
eq(rung(m(all + 200)), 0, "a wide header folds nothing");
eq(rung(m(all - 1)), 1, "one pixel short: the size goes first, with no overflow button");
eq(rung(m(all - 44)), 1, "the size alone makes the room");
eq(rung(m(all - 45)), 3, "the first button to fold brings the overflow button, so two go");
eq(rung(m(all - 44 - 32)), 3, "two buttons out pay for the overflow button");
eq(rung(m(all - 44 - 33)), 4, "a pixel less: a third");
eq(rung(m(base + more)), 5, "only what never folds and the overflow button: everything folds");
eq(rung(m(base)), 5, "narrower still: everything folds, the title gives up its floor");
eq(rung(m(all - 1.4 + 0.5)), 1, "rounding: a fraction over half a pixel short still folds");
eq(rung(m(all - 0.4)), 0, "rounding: under half a pixel short does not");

/* No items at all (created-files hidden, no bookmarks, no other patches). */
eq(rung({ avail: 100, base: 300, more, units: [] }), 0, "nothing to fold");

/* Items that are only inner never bring the overflow button. */
eq(rung({ avail: 150, base: 120, more, units: [{ w: 40, top: false }] }), 1, "an inner item folds alone");

console.log("  header-fit rung: " + passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
