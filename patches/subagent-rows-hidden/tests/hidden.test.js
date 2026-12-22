/* Which rows stay out of the main chat: the app's own check alone, and with the
   patch, in the states a panel can be in when an agent's row arrives.
 *     node patches/subagent-rows-hidden/tests/hidden.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const read = (...p) => fs.readFileSync(path.join(__dirname, ...p), "utf8");
const ctx = vm.createContext({ window: {} });
vm.runInContext(read("upstream-2.1.355.js"), ctx);
vm.runInContext(read("..", "js", "agentRow.js"), ctx);
const app = ctx._Le;
const patched = vm.runInContext("(agents, messages, id) => " + read("..", "js", "ask.js").trim()
  .replace("__ASK__", "_Le(agents, messages, id)").replace("__ARGS__", "agents, messages, id"), ctx);

const ASYNC = "Async agent launched successfully. (This tool result is internal metadata)\nagentId: a1 ";
const call = (id, name, more = {}) => ({
  type: "assistant", hiddenFromChat: more.hidden, parentToolUseId: more.parent ?? null,
  content: [{ content: { type: "tool_use", id, name }, toolResult: { value: more.result && { content: more.result } } }],
});
const agents = (...list) => new Map(list.map((a, i) => ["a" + i, { taskId: "a" + i, ...a }]));
const text = [{ type: "text", text: "hello" }];

// [the case, agents, loaded messages, row's parent id, hidden by the app, hidden with the patch]
const CASES = [
  ["fresh background agent", agents({ toolUseId: "launch", isBackgrounded: true }),
    [call("launch", "Agent", { result: ASYNC })], "launch", true, true],
  ["fresh background agent, its launch not in the map yet", agents(), [call("launch", "Agent")], "launch", false, false],
  ["resumed agent, launch card not loaded, known by its SendMessage call", agents({ toolUseId: "send", isBackgrounded: true }),
    [call("send", "SendMessage")], "launch", false, true],
  ["running agent after a reload, not known, launch card not loaded", agents(), [], "launch", false, true],
  ["background agent known by its launch, card not loaded", agents({ toolUseId: "launch", isBackgrounded: true }),
    [], "launch", false, true],
  ["background agent whose launch card is itself hidden", agents({ toolUseId: "launch", isBackgrounded: true }),
    [call("launch", "Agent", { hidden: true })], "launch", false, true],
  ["resumed agent, both cards loaded", agents({ toolUseId: "launch", wakeToolUseIds: ["send"], isBackgrounded: true }),
    [call("launch", "Agent", { result: ASYNC }), call("send", "SendMessage")], "launch", true, true],
  ["flag unset, launched async", agents({ toolUseId: "launch" }), [call("launch", "Agent", { result: ASYNC })], "launch", false, true],
  ["flag unset, launched async, result in blocks", agents({ toolUseId: "launch" }),
    [call("launch", "Agent", { result: [{ type: "text", text: ASYNC }] })], "launch", false, true],
  ["flag unset, no result yet", agents({ toolUseId: "launch" }), [call("launch", "Agent")], "launch", false, false],
  ["foreground agent", agents({ toolUseId: "launch", isBackgrounded: false }), [call("launch", "Agent")], "launch", false, false],
  ["foreground agent, launch card not loaded", agents({ toolUseId: "launch", isBackgrounded: false }), [], "launch", false, false],
  ["foreground agent, not in the map", agents(), [call("launch", "Agent", { result: text })], "launch", false, false],
  ["skill run in the main chat", agents(), [call("launch", "Skill")], "launch", false, false],
  ["foreground agent inside a foreground agent", agents({ toolUseId: "launch", isBackgrounded: false },
    { toolUseId: "inner", parentToolUseId: "launch", isBackgrounded: false }),
    [call("launch", "Agent"), call("inner", "Agent", { parent: "launch" })], "inner", true, true],
  ["agent inside a resumed agent, neither card loaded", agents({ toolUseId: "send", isBackgrounded: true }),
    [call("send", "SendMessage")], "inner", false, true],
];

let failed = 0;
for (const [name, map, messages, id, byApp, byPatch] of CASES) {
  const got = [app(map, messages, id), patched(map, messages, id)];
  const ok = got[0] === byApp && got[1] === byPatch;
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: app ${got[0]}, patched ${got[1]}`);
}

// The main chat's own rows carry no parent id: the site's guard never asks.
const guard = (row) => (row.type === "assistant" || row.type === "user") && !!row.parent_tool_use_id && patched(agents(), [], row.parent_tool_use_id);
const own = guard({ type: "assistant", parent_tool_use_id: null });
if (own) failed++;
console.log(`${own ? "FAIL" : "ok  "} the main chat's own call: patched ${own}`);
console.log(failed ? failed + " failed" : "all passed");
process.exit(failed ? 1 : 0);
