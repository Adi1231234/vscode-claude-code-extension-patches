/* The app's own check that a row belongs to an agent (`_Le`) and what it
   calls, verbatim from 2.1.355's webview/index.js. Read by hidden.test.js. */
var Wr = "Agent", Si = "Task", mv = "Skill", tIe = "skill__", al = "SendMessage";

function _Le(e,t,n){let o;for(let a of e.values())if(op(a).includes(n)){o=a;break}if(o?.isBackgrounded===!0){let a=new Set,i=o;while(i!==void 0&&!a.has(i.taskId)){if(i.isBackgrounded===!0&&(i.keptOverClear||zOt(t,i)))return!0;a.add(i.taskId),i=RLe(e,i)}return!1}if(o!==void 0&&o.isBackgrounded===void 0)return!1;return typeof(o?.parentToolUseId!==void 0?o.parentToolUseId:pD(t,n))==="string"}
function RLe(e,t){if(!t.parentToolUseId)return;for(let n of e.values())if(op(n).includes(t.parentToolUseId))return n;return}
function zOt(e,t){let n=CLe(t),o=n===void 0?void 0:PJ(e,n);return o!==void 0&&!o.hiddenFromChat&&o.content.some((r)=>r.content.type==="tool_use"&&r.content.id===n&&DJ(r.content.name))}
function CLe(e){return op(e).at(-1)}
function op(e){return e.toolUseId===void 0?e.wakeToolUseIds??[]:[e.toolUseId,...e.wakeToolUseIds??[]]}
function PJ(e,t){for(let n=e.length-1;n>=0;n--){let o=ce(e,n);if(o.type!=="assistant")continue;for(let r of o.content)if(r.content.type==="tool_use"&&r.content.id===t)return o}return}
function pD(e,t){let n=PJ(e,t);if(n===void 0)return;return n.sdkParentToolUseId!==void 0?n.sdkParentToolUseId:n.parentToolUseId}
function ce(e,t){let n=e[t];if(n===void 0){let o=TypeError("Read an index that holds nothing");throw Error.captureStackTrace?.(o,ce),o}return n}
function Rv(e){return e===Wr||e===Si||e===mv||e.startsWith(tIe)}
function DJ(e){return Rv(e)||e===al}
