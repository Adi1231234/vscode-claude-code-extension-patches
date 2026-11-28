/* The rule this patch adds to, verbatim from the 2.1.332 extension bundle:
   n8 is "does this frame keep the turn over?", tBe the at-rest rule built on
   it, OMe and bxn what n8 reads. Kept as the baseline the test runs beside the
   patch. */
var bxn=new Set(["ui_toast","ui_status","ui_log","ui_invalidate","ui_panes","ui_placed","ui_scroll","ui_focus"]);
function OMe(e){return typeof e==="string"&&bxn.has(e)}
function n8(e,t,n,r){if(t.type==="result")return t.is_error!==!0&&n===0&&r===0;if(t.type==="system"&&t.subtype==="session_state_changed")return t.state==="idle"?e:!1;if(t.type==="command_lifecycle")return t.state==="completed"||t.state==="cancelled"||t.state==="discarded"||t.state==="refused"?e:!1;if(t.type==="system"&&t.subtype==="background_tasks_changed")return r===0?e:!1;if(t.type==="prompt_suggestion"||t.type==="system"&&(t.subtype==="session_title_changed"||t.subtype==="plugin_install")||t.type==="system"&&(OMe(t.subtype)||t.subtype==="commands_changed")||t.type==="system"&&(t.subtype==="slack_tag_status"||t.subtype==="slack_tag_activity"||t.subtype==="slack_tag_sign_in"||t.subtype==="slack_tag_title"))return e;return!1}
function tBe(e,t,n,r){if(t.resume_held_for_plan===!0)return e||n===0&&r===0;if(t.type==="auth_status"&&t.isAuthenticating===!1||t.type==="rate_limit_event"||t.type==="system"&&(t.subtype==="status"&&t.status===null||t.subtype==="commands_changed"||t.subtype==="dev_intent"||t.subtype==="notification"||t.subtype==="informational"||t.subtype?.startsWith("hook_")===!0))return e;return n8(e,t.type==="result"?{...t,is_error:!1}:t,n,r)}
