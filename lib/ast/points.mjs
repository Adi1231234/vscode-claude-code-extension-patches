/* Where an edit goes, said so that PowerShell can find it again.

   A query names a place in the tree; apply.ps1 edits the bundle as text, one
   patch after another. So every place becomes the shortest stretch of the
   original text that occurs exactly once and ends (or starts) right at it:
   `find` is that text, `at` is where in it the edit goes, `remove` how many
   characters after `at` it replaces. lib/Ast.ps1 looks for `find` in the text
   as it stands when the patch runs, and refuses unless it is still there once.

   It grows away from the edit, on one side only: a patch before this one that
   put something at the same place does not break the stretch, it just lands
   on the other side of it. Several hooks at the top of one listener stack up
   the way they always have. */

const STEP = 12;
const MAX = 4000;

function once(src, s) {
    const i = src.indexOf(s);
    return i >= 0 && src.indexOf(s, i + 1) < 0;
}

/* side "left": the stretch ends at `start` (insert after what is before it);
   "right": it starts at `end` (insert before what follows). `start..end` is
   what is replaced, empty for an insertion. */
export function toEdit(src, start, end, side) {
    const body = src.slice(start, end);
    for (let n = side === 'left' ? 1 : 0; n <= MAX; n += n ? STEP : 1) {
        const find = side === 'left' ? src.slice(Math.max(0, start - n), end) : src.slice(start, end + n);
        const at = side === 'left' ? find.length - body.length : 0;
        if (find.length && once(src, find)) return { find, at, remove: body.length };
        if ((side === 'left' && start - n <= 0) || (side === 'right' && end + n >= src.length)) break;
    }
    throw new Error(`no stretch of text around ${start}..${end} occurs once`);
}

/* What a query hands back for a place; turned into an edit by resolve(). */
export const marker = (start, end, side) => ({ __place: true, start, end, side });

/* Every place in a query's answer, however deeply nested, becomes an edit. */
export function resolvePlaces(src, value) {
    if (Array.isArray(value)) return value.map((v) => resolvePlaces(src, v));
    if (value && value.__place) return toEdit(src, value.start, value.end, value.side);
    if (value && typeof value === 'object') {
        const out = {};
        for (const [k, v] of Object.entries(value)) out[k] = resolvePlaces(src, v);
        return out;
    }
    return value;
}
