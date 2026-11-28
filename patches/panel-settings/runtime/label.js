/* What the toast says underneath the title: the conversation's own summary if
   it has one yet, else the folder it is running in, else nothing. A toast that
   only says "Claude finished" is useless with three windows open.

   `unwrap` because these fields are signals, but not uniformly across versions
   - reading .value off a plain string would quietly yield undefined and cost
   the toast its only identifying line. The backslash is built rather than
   written, the idiom of the days the panel scripts sat inside a template
   literal in extension.js (until 2026-11-29). */
function __ccSettingsSessionLabel(session) {
    try {
        var summary = __ccSettingsUnwrap(session.summary);
        if (summary) return String(summary);
        var cwd = __ccSettingsUnwrap(session.cwd);
        if (cwd) {
            var parts = String(cwd).split(String.fromCharCode(92)).join("/").split("/").filter(Boolean);
            return parts.length ? parts[parts.length - 1] : "";
        }
    } catch (e) {}
    return "";
}

function __ccSettingsUnwrap(field) {
    if (field === null || field === undefined) return undefined;
    if (typeof field === "object" && "value" in field) return field.value;
    return field;
}
