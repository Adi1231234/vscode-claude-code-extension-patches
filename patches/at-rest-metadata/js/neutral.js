/* AT-REST-METADATA */
// A status frame the CLI sends about a turn, not as part of one, leaves the
// state where it was. Upstream groups these three as metadata where it reads
// them off the CLI, and they carry no work. Without this the CLI's clear of the
// progress line, sent as `task_summary` with `detail: null` right after the
// turn's result whenever Remote Control watches the session, made a chat at
// rest count as working until its next turn.
if (__FRAME__.type === "system" &&
    (__FRAME__.subtype === "post_turn_summary" ||
        __FRAME__.subtype === "task_summary" ||
        __FRAME__.subtype === "session_metadata")) {
    return __PREV__;
}
