// test/hooks/orchestrator.test.js
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PHASE,
  ORCHESTRATOR_SECTION,
  ORCHESTRATOR_ORDER,
  PLAN_END_MARKER,
  PLANNER_TOOLS,
  createOrchestrator,
  attachOrchestrator,
  parseModelRef,
  messageText,
  userPinnedModel,
  looksLikeImplementationTask,
  isFrictionTool,
  isToolFailure,
  extractExitCode,
  detectHandBack,
  detectPlanComplete,
  extractPlan,
  plannerPrompt,
  executorPrompt,
} from "../../lib/hooks/orchestrator.js";

const BASELINE = Object.freeze({ provider: "test", model: "base" });

function makeAgent(id = "a1") {
  let current = { ...BASELINE };
  const selected = [];
  const steered = [];
  const agent = {
    id,
    session: { id, messages: [] },
    model: {
      current: () => current,
      select: (sel) => {
        selected.push(sel);
        current = sel;
      },
    },
    steer: async (msg) => {
      steered.push(msg);
    },
    __selected: selected,
    __steered: steered,
  };
  return agent;
}

function makeCtx() {
  return { logger: { info() {}, warn() {}, error() {} } };
}

function makeCfg(overrides = {}) {
  return {
    enabled: true,
    provider: "test",
    modules: { orchestrator: true },
    orchestrator: {
      plannerModel: "planner-x",
      executorModel: "executor-y",
      plannerEffort: "",
      executorEffort: "",
      maxHandoffs: 2,
      reviewEverySteps: 0,
      ...overrides,
    },
  };
}

function makeTelemetry() {
  const events = [];
  return {
    events,
    recordOrchestrator(event) {
      events.push(event);
    },
  };
}

function makeOrchestrator(cfgOverrides = {}) {
  const cfg = makeCfg(cfgOverrides);
  const telemetry = makeTelemetry();
  const orch = createOrchestrator(makeCtx(), () => cfg, telemetry);
  return { orch, cfg, telemetry };
}

const TASK = "Implement the orchestrator feature hook and wire it into the plugin index.";
const PLAN_TEXT = `Plan:\n1. edit lib/index.js\n2. run npm test\nVerify: npm test passes.\n${PLAN_END_MARKER}`;

// ---------- helpers ----------

test("parseModelRef: provider/model, bare with fallback, bare without fallback, empty", () => {
  assert.deepEqual(parseModelRef("openai/gpt-5", "fallback"), { provider: "openai", model: "gpt-5" });
  assert.deepEqual(parseModelRef("planner-x", "test"), { provider: "test", model: "planner-x" });
  assert.deepEqual(parseModelRef("planner-x"), { model: "planner-x" });
  assert.equal(parseModelRef("", "test"), null);
  assert.equal(parseModelRef(null, "test"), null);
});

test("messageText: string, content array, text field", () => {
  assert.equal(messageText("hello"), "hello");
  assert.equal(messageText({ content: [{ type: "text", text: "a" }, { type: "text", text: "b" }] }), "a\nb");
  assert.equal(messageText({ text: "plain" }), "plain");
  assert.equal(messageText(null), "");
});

test("userPinnedModel detects explicit model pins", () => {
  assert.equal(userPinnedModel("use the model gpt-5"), true);
  assert.equal(userPinnedModel("switch to the provider openrouter"), true);
  assert.equal(userPinnedModel("implement the orchestrator module"), false);
});

test("looksLikeImplementationTask: questions vs tasks", () => {
  assert.equal(looksLikeImplementationTask("What is the purpose of lib/index.js?"), false);
  assert.equal(looksLikeImplementationTask("Explain how the hook works"), false);
  assert.equal(looksLikeImplementationTask(TASK), true);
  assert.equal(looksLikeImplementationTask("short"), false);
  assert.equal(looksLikeImplementationTask("Please add a new endpoint for the orchestrator status route"), true);
});

test("isFrictionTool: edit always, pwsh only for verification commands", () => {
  assert.equal(isFrictionTool({ name: "edit", args: {} }), true);
  assert.equal(isFrictionTool({ name: "write", args: {} }), true);
  assert.equal(isFrictionTool({ name: "pwsh", args: { command: "npm test" } }), true);
  assert.equal(isFrictionTool({ name: "pwsh", args: { command: "node --test test/x.test.js" } }), true);
  assert.equal(isFrictionTool({ name: "pwsh", args: { command: "Get-Date" } }), false);
  assert.equal(isFrictionTool({ name: "read", args: {} }), false);
});

test("isToolFailure: flags and text patterns", () => {
  assert.equal(isToolFailure({ isError: true }), true);
  assert.equal(isToolFailure({ ok: false }), true);
  assert.equal(isToolFailure({ error: "boom" }), true);
  assert.equal(isToolFailure({ exitCode: 1 }), true);
  assert.equal(isToolFailure({ status: 2 }), true);
  assert.equal(isToolFailure({ stderr: "BUILD FAILED" }), true);
  assert.equal(isToolFailure({ text: "3 failed" }), true);
  assert.equal(isToolFailure({ text: "all tests passed" }), false);
  assert.equal(isToolFailure(null), false);
});

test("extractExitCode: numeric and bracketed text", () => {
  assert.equal(extractExitCode({ exitCode: 3 }), 3);
  assert.equal(extractExitCode({ text: "done [exit code: 1]" }), 1);
  assert.equal(extractExitCode({ text: "exit code: 2" }), 2);
  assert.equal(extractExitCode({ text: "ok" }), null);
});

test("detectHandBack: marked and bare forms", () => {
  assert.equal(detectHandBack("<!-- hand-back: npm test fails -->"), "npm test fails");
  assert.equal(detectHandBack("<!-- handback -->"), "unspecified friction");
  assert.equal(detectHandBack("HAND BACK: interface mismatch"), "interface mismatch");
  assert.equal(detectHandBack("all good"), null);
});

test("detectPlanComplete and extractPlan", () => {
  assert.equal(detectPlanComplete(PLAN_TEXT), true);
  assert.equal(detectPlanComplete("<!-- plan-ready -->"), true);
  assert.equal(detectPlanComplete("no marker here"), false);
  const plan = extractPlan(PLAN_TEXT);
  assert.ok(plan.includes("edit lib/index.js"));
  const huge = `${"x".repeat(9000)}\n${PLAN_END_MARKER}`;
  const trimmed = extractPlan(huge);
  assert.ok(trimmed.endsWith("[plan truncated]"));
  assert.equal(trimmed.length, 6000 + "\n[plan truncated]".length);
});

// ---------- createOrchestrator ----------

test("beginTurn: disabled config returns null", () => {
  const cfg = makeCfg();
  cfg.enabled = false;
  const orch = createOrchestrator(makeCtx(), () => cfg, makeTelemetry());
  const agent = makeAgent();
  assert.equal(orch.beginTurn(agent, TASK, 1), null);
});

test("beginTurn: question with planner configured goes to REVIEW", () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  const s = orch.beginTurn(agent, "What is the purpose of lib/index.js?", 1);
  assert.equal(s.phase, PHASE.REVIEW);
  assert.equal(s.question, true);
  assert.deepEqual(agent.__selected[0], { provider: "test", model: "planner-x" });
});

test("beginTurn: question without planner model stays IDLE", () => {
  const { orch } = makeOrchestrator({ plannerModel: "" });
  const agent = makeAgent();
  const s = orch.beginTurn(agent, "What is the purpose of lib/index.js?", 1);
  assert.equal(s.phase, PHASE.IDLE);
  assert.equal(agent.__selected.length, 0);
});

test("beginTurn: implementation task goes to PLANNING and selects planner", () => {
  const { orch, telemetry } = makeOrchestrator();
  const agent = makeAgent();
  const s = orch.beginTurn(agent, TASK, 1);
  assert.equal(s.phase, PHASE.PLANNING);
  assert.deepEqual(agent.__selected[0], { provider: "test", model: "planner-x" });
  assert.deepEqual(telemetry.events, ["plan"]);
});

test("beginTurn: pinned model turn stays IDLE", () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  const s = orch.beginTurn(agent, "use the model planner-x to do this", 1);
  assert.equal(s.phase, PHASE.IDLE);
});

test("decorateAssembly: planning filters tools to read-only set and appends section", () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  const out = orch.decorateAssembly(agent, {
    tools: [{ name: "read" }, { name: "edit" }, { name: "pwsh" }, { name: "grep" }],
    sections: [{ name: "other", order: 1, text: "x" }],
  });
  assert.deepEqual(out.tools.map((t) => t.name).filter((n) => PLANNER_TOOLS.has(n)), ["read", "grep"]);
  assert.equal(out.tools.length, 2);
  const section = out.sections[out.sections.length - 1];
  assert.equal(section.name, ORCHESTRATOR_SECTION);
  assert.equal(section.order, ORCHESTRATOR_ORDER);
  assert.ok(section.text.includes("plan"));
});

test("decorateAssembly: executing keeps all tools", () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  orch.noteAssistantText(agent.id, PLAN_TEXT);
  assert.equal(orch.stateFor(agent.id).phase, PHASE.EXECUTING);
  const out = orch.decorateAssembly(agent, { tools: [{ name: "read" }, { name: "edit" }], sections: [] });
  assert.equal(out.tools.length, 2);
});

test("decorateAssembly: single active agent is resolved without an agent argument", () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  // system-prompt/assemble gives AssembleContext, which has no agent field.
  const out = orch.decorateAssembly(undefined, {
    tools: [{ name: "read" }, { name: "edit" }, { name: "pwsh" }, { name: "grep" }],
    sections: [],
  });
  assert.equal(out.tools.length, 2, "read-only filter must still apply");
  const section = out.sections[out.sections.length - 1];
  assert.equal(section.name, ORCHESTRATOR_SECTION);
  assert.ok(section.text.includes("ORCHESTRATOR MODE ACTIVE"));
  assert.ok(section.text.includes("plan-complete"));
});

test("decorateAssembly: ambiguous active agents leave the assembly alone", () => {
  const { orch } = makeOrchestrator();
  const a1 = makeAgent("a1");
  const a2 = makeAgent("a2");
  orch.beginTurn(a1, TASK, 1);
  orch.beginTurn(a2, TASK, 1);
  const assembly = { tools: [{ name: "read" }, { name: "edit" }], sections: [] };
  const out = orch.decorateAssembly(undefined, assembly);
  assert.equal(out.tools.length, 2);
  assert.equal(out.sections.length, 0, "no cross-wired phase text when two agents are active");
});

test("orchestrator: hand-off records plan steps and completion timestamp in snapshot", () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  orch.noteAssistantText(agent.id, "1. Read config\n2. Edit the file\n3. Run tests\n<!-- plan-complete -->");
  const snap = orch.snapshot(agent.id);
  assert.equal(snap.phase, PHASE.EXECUTING);
  assert.equal(snap.planSteps, 3);
  assert.ok(snap.planCompleteAt > 0);
});

test("orchestrator: unnumbered plan still hands off with zero counted steps", () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  orch.noteAssistantText(agent.id, "Read then edit. <!-- plan-complete -->");
  const snap = orch.snapshot(agent.id);
  assert.equal(snap.phase, PHASE.EXECUTING);
  assert.equal(snap.planSteps, 0);
});

test("orchestrator: question turns expose no plan completion fields", () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, "what does gateTool do?", 1);
  const snap = orch.snapshot(agent.id);
  assert.equal(snap.phase, PHASE.REVIEW);
  assert.equal(snap.planSteps, 0);
  assert.equal(snap.planCompleteAt, 0);
});

test("plannerPrompt: states orchestrator mode, roles, and the hand-off marker", () => {
  const text = plannerPrompt();
  assert.ok(text.includes("ORCHESTRATOR MODE ACTIVE"));
  assert.ok(text.includes("You are the PLANNER"));
  assert.ok(text.includes(PLAN_END_MARKER));
  assert.ok(/[Vv]erify:/.test(text));
});

test("executorPrompt: announces unlocked tools and the hand-back marker", () => {
  const text = executorPrompt("1. Goal: fix bug");
  assert.ok(text.includes("ORCHESTRATOR MODE ACTIVE"));
  assert.ok(text.includes("EXECUTOR"));
  assert.ok(text.includes("UNLOCKED"));
  assert.ok(text.includes("hand-back:"));
  assert.ok(text.includes("1. Goal: fix bug"));
});

test("gateTool: planner phases deny mutating tools, allow read-only", async () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  const deny = await orch.gateTool(agent, "edit");
  assert.equal(deny.kind, "cancel");
  assert.ok(deny.reason.includes(PLAN_END_MARKER));
  assert.equal(await orch.gateTool(agent, "read"), null);
  orch.noteAssistantText(agent.id, PLAN_TEXT);
  assert.equal(await orch.gateTool(agent, "edit"), null);
});

test("gateTool: audited read-only additions allowed in planning", async () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  for (const name of ["read_image", "tokenslash_triage", "tokenslash_diagnose", "terminal_read", "terminal_list", "team_task_list", "team_task_get", "plugin_market", "session_event_trace", "todo_write", "genui_html", "present"]) {
    assert.equal(await orch.gateTool(agent, name), null, `${name} should be allowed`);
  }
  assert.equal(PLANNER_TOOLS.has("session_trace_search"), false);
});

test("gateTool: denylist and unknown tools fail closed without Jev fallback", async () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  for (const name of ["pwsh", "write", "subagent", "workflow", "send_message", "create_goal"]) {
    assert.equal((await orch.gateTool(agent, name)).kind, "cancel", `${name} should be denied`);
  }
  // Unknown tool not in either set: default config denies (fallback off in makeCfg).
  assert.equal((await orch.gateTool(agent, "some_unknown_tool")).kind, "cancel");
});

test("gateTool: Jev fallback allows safe unknown tool once and caches the result", async () => {
  const cfg = makeCfg();
  cfg.modules.orchestratorJevFallback = true;
  let calls = 0;
  const jev = { triage: async () => { calls += 1; return { answers: { planner_gate: { choice: "safe" } } }; } };
  const orch = createOrchestrator(makeCtx(), () => cfg, makeTelemetry(), () => jev);
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  assert.equal(await orch.gateTool(agent, "unknown_safe_tool"), null);
  assert.equal(await orch.gateTool(agent, "unknown_safe_tool"), null);
  assert.equal(calls, 1, "second call must be served from cache");
});

test("gateTool: Jev fallback denies destructive, external, skipped, and erroring classifications", async () => {
  const cfg = makeCfg();
  cfg.modules.orchestratorJevFallback = true;
  const scenarios = {
    destructive: { answers: { planner_gate: { choice: "destructive" } } },
    external: { answers: { planner_gate: { choice: "external" } } },
    skipped: { skipped: true },
    bogus: { answers: { planner_gate: { choice: "wat" } } },
  };
  for (const [label, reply] of Object.entries(scenarios)) {
    const jev = { triage: async () => reply };
    const orch = createOrchestrator(makeCtx(), () => cfg, makeTelemetry(), () => jev);
    const agent = makeAgent();
    orch.beginTurn(agent, TASK, 1);
    assert.equal((await orch.gateTool(agent, `unknown_${label}`)).kind, "cancel", `${label} should be denied`);
  }
  const throwing = createOrchestrator(makeCtx(), () => cfg, makeTelemetry(), () => { throw new Error("client down"); });
  const agent = makeAgent();
  throwing.beginTurn(agent, TASK, 1);
  assert.equal((await throwing.gateTool(agent, "unknown_tool")).kind, "cancel", "getter throw should fail closed");
});

test("noteAssistantText: plan marker hands off to executor with plan captured", () => {
  const { orch, telemetry } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  orch.noteAssistantText(agent.id, PLAN_TEXT);
  const s = orch.stateFor(agent.id);
  assert.equal(s.phase, PHASE.EXECUTING);
  assert.ok(s.plan.includes("edit lib/index.js"));
  assert.deepEqual(agent.__selected[1], { provider: "test", model: "executor-y" });
  assert.deepEqual(telemetry.events, ["plan", "execute"]);
});

test("observeToolResult: double identical failure hands back to planner", () => {
  const { orch, telemetry } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  orch.noteAssistantText(agent.id, PLAN_TEXT);
  const exec = { name: "pwsh", args: { command: "npm test" }, agent };
  const result = { stderr: "[exit code: 1]", exitCode: 1 };
  orch.observeToolResult(agent, exec, result);
  assert.equal(orch.stateFor(agent.id).phase, PHASE.EXECUTING);
  orch.observeToolResult(agent, exec, result);
  const s = orch.stateFor(agent.id);
  assert.equal(s.phase, PHASE.HANDOFF);
  assert.equal(s.handoffs, 1);
  assert.ok(s.lastReason.includes("pwsh"));
  assert.deepEqual(telemetry.events, ["plan", "execute", "handback"]);
});

test("observeToolResult: success resets the failure streak", () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  orch.noteAssistantText(agent.id, PLAN_TEXT);
  const exec = { name: "pwsh", args: { command: "npm test" }, agent };
  orch.observeToolResult(agent, exec, { exitCode: 1 });
  orch.observeToolResult(agent, exec, { exitCode: 0, text: "passed" });
  orch.observeToolResult(agent, exec, { exitCode: 1 });
  assert.equal(orch.stateFor(agent.id).phase, PHASE.EXECUTING);
});

test("handBack budget: exhausted budget stays on the executor", () => {
  const { orch } = makeOrchestrator({ maxHandoffs: 1 });
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  orch.noteAssistantText(agent.id, PLAN_TEXT);
  const exec = { name: "pwsh", args: { command: "npm test" }, agent };
  const fail = { exitCode: 1 };
  orch.observeToolResult(agent, exec, fail);
  orch.observeToolResult(agent, exec, fail);
  assert.equal(orch.stateFor(agent.id).phase, PHASE.HANDOFF);
  orch.noteAssistantText(agent.id, PLAN_TEXT);
  orch.observeToolResult(agent, exec, fail);
  orch.observeToolResult(agent, exec, fail);
  const s = orch.stateFor(agent.id);
  assert.equal(s.phase, PHASE.EXECUTING);
  assert.equal(s.handoffs, 1);
});

test("requestReview: mid-work message routes to planner, keeps reviewNote", () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  orch.noteAssistantText(agent.id, PLAN_TEXT);
  const ok = orch.requestReview(agent, "please stop adding endpoints");
  assert.equal(ok, true);
  const s = orch.stateFor(agent.id);
  assert.equal(s.phase, PHASE.REVIEW);
  assert.equal(s.reviewNote, "please stop adding endpoints");
  s.phase = PHASE.HANDOFF;
  assert.equal(orch.requestReview(agent, "ignored during handoff"), false);
});

test("afterStep: review cadence flips executor into REVIEW", () => {
  const { orch } = makeOrchestrator({ reviewEverySteps: 2 });
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  orch.noteAssistantText(agent.id, PLAN_TEXT);
  orch.decorateAssembly(agent, { tools: [], sections: [] });
  orch.decorateAssembly(agent, { tools: [], sections: [] });
  assert.equal(orch.stateFor(agent.id).reviewDue, true);
  const flipped = orch.afterStep(agent);
  assert.equal(flipped, true);
  assert.equal(orch.stateFor(agent.id).phase, PHASE.REVIEW);
});

test("onTurnStopping: planner without marker nudges then finishes", async () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  orch.states.get(agent.id).lastText = "thinking out loud, no marker";
  await orch.onTurnStopping(agent, 1);
  assert.equal(agent.__steered.length, 1);
  assert.ok(agent.__steered[0].content.includes(PLAN_END_MARKER));
  await orch.onTurnStopping(agent, 1);
  await orch.onTurnStopping(agent, 1);
  const s = orch.stateFor(agent.id);
  assert.equal(s.phase, PHASE.IDLE);
  assert.deepEqual(agent.model.current(), BASELINE);
});

test("onTurnStopping: executing without markers finishes and restores baseline", async () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  orch.noteAssistantText(agent.id, PLAN_TEXT);
  orch.states.get(agent.id).lastText = "work done, tests green";
  await orch.onTurnStopping(agent, 1);
  assert.equal(orch.stateFor(agent.id).phase, PHASE.IDLE);
  assert.equal(agent.__steered.length, 0);
  assert.deepEqual(agent.model.current(), BASELINE);
});

test("onTurnStopping: REVIEW with stop intent finishes stopped-by-user", async () => {
  const { orch, telemetry } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  orch.noteAssistantText(agent.id, PLAN_TEXT);
  orch.requestReview(agent, "stop everything");
  await orch.onTurnStopping(agent, 1);
  assert.equal(orch.stateFor(agent.id).phase, PHASE.IDLE);
  assert.equal(telemetry.events[telemetry.events.length - 1], "finished");
});

test("onTurnStopping: planner with marker steers to the executor", async () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  orch.states.get(agent.id).lastText = PLAN_TEXT;
  await orch.onTurnStopping(agent, 1);
  assert.equal(orch.stateFor(agent.id).phase, PHASE.EXECUTING);
  assert.equal(agent.__steered.length, 1);
  assert.ok(agent.__steered[0].content.includes("Execute it now"));
});

test("snapshot and listStates report phases", () => {
  const { orch } = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  const snap = orch.snapshot(agent.id);
  assert.equal(snap.phase, PHASE.PLANNING);
  const list = orch.listStates();
  assert.equal(list.length, 1);
  assert.equal(list[0].agentId, agent.id);
  assert.equal(orch.snapshot("missing").phase, PHASE.IDLE);
});

// ---------- attachOrchestrator ----------

function makeEventCtx() {
  const listeners = new Map();
  const ctx = {
    logger: { info() {}, warn() {}, error() {} },
    on(event, listener) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(listener);
      return () => {
        const arr = listeners.get(event);
        const i = arr.indexOf(listener);
        if (i >= 0) arr.splice(i, 1);
      };
    },
    fire(event, ...args) {
      const arr = listeners.get(event) || [];
      const results = [];
      for (const l of arr) results.push(l(...args));
      return results;
    },
    count(event) {
      return (listeners.get(event) || []).length;
    },
  };
  return ctx;
}

test("attachOrchestrator: inbox claimed begins the turn", () => {
  const { orch, cfg } = makeOrchestrator();
  const ctx = makeEventCtx();
  const cleanup = attachOrchestrator(ctx, orch, () => cfg);
  const agent = makeAgent();
  const next = () => "ok";
  const [ret] = ctx.fire("agent/inbox/claimed", { agent, message: { role: "user", content: TASK }, turn: 1 }, next);
  assert.equal(ret, "ok");
  assert.equal(orch.stateFor(agent.id).phase, PHASE.PLANNING);
  cleanup();
  assert.equal(ctx.count("agent/inbox/claimed"), 0);
});

test("attachOrchestrator: inserted message triggers review", () => {
  const { orch, cfg } = makeOrchestrator();
  const ctx = makeEventCtx();
  attachOrchestrator(ctx, orch, () => cfg);
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  orch.noteAssistantText(agent.id, PLAN_TEXT);
  ctx.fire("agent/inbox/inserted", { agent, message: { role: "user", content: "progress?" } });
  assert.equal(orch.stateFor(agent.id).phase, PHASE.REVIEW);
});

test("attachOrchestrator: own steer() continuations are ignored by inbox handlers", () => {
  const { orch, cfg } = makeOrchestrator();
  const ctx = makeEventCtx();
  attachOrchestrator(ctx, orch, () => cfg);
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  orch.noteAssistantText(agent.id, PLAN_TEXT);
  assert.equal(orch.stateFor(agent.id).phase, PHASE.EXECUTING);
  // "Plan accepted. Execute it now…" claims for the next step: not a user turn.
  ctx.fire("agent/inbox/claimed", {
    agent,
    message: { role: "user", content: "Plan accepted. Execute it now.", source: { kind: "tokenslash-orchestrator" } },
    turn: 1,
  });
  ctx.fire("agent/inbox/inserted", {
    agent,
    message: { role: "user", content: "Plan accepted. Execute it now.", source: { kind: "tokenslash-orchestrator" } },
  });
  assert.equal(orch.stateFor(agent.id).phase, PHASE.EXECUTING);
  assert.equal(orch.stateFor(agent.id).reviews, 0);
  // Real user message mid-execution still routes to review.
  ctx.fire("agent/inbox/inserted", { agent, message: { role: "user", content: "how is it going?" } });
  assert.equal(orch.stateFor(agent.id).phase, PHASE.REVIEW);
});

test("attachOrchestrator: stale new turn re-classifies instead of forcing review", () => {
  const { orch, cfg } = makeOrchestrator();
  const ctx = makeEventCtx();
  attachOrchestrator(ctx, orch, () => cfg);
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  assert.equal(orch.stateFor(agent.id).phase, PHASE.PLANNING);
  // New turn after the planning turn ended without a plan (interrupted/errored):
  // re-classify the task, don't lock the rest of the session into REVIEW.
  ctx.fire("agent/inbox/claimed", { agent, message: { role: "user", content: TASK }, turn: 2 });
  assert.equal(orch.stateFor(agent.id).phase, PHASE.PLANNING);
  assert.equal(orch.stateFor(agent.id).turn, 2);
});

test("attachOrchestrator: session assistant message hands off to executor", () => {
  const { orch, cfg } = makeOrchestrator();
  const ctx = makeEventCtx();
  attachOrchestrator(ctx, orch, () => cfg);
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  ctx.fire("session/event", { id: agent.id }, {
    type: "assistant/message",
    data: { message: { content: [{ type: "text", text: PLAN_TEXT }] } },
  });
  assert.equal(orch.stateFor(agent.id).phase, PHASE.EXECUTING);
});

test("attachOrchestrator: turn-stopping returns steered continuation", async () => {
  const { orch, cfg } = makeOrchestrator();
  const ctx = makeEventCtx();
  attachOrchestrator(ctx, orch, () => cfg);
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  orch.states.get(agent.id).lastText = PLAN_TEXT;
  const [ret] = ctx.fire("agent/turn-stopping", { agent, turn: 1 });
  await ret;
  assert.equal(orch.stateFor(agent.id).phase, PHASE.EXECUTING);
  assert.equal(agent.__steered.length, 1);
});

test("attachOrchestrator: disposed drops state", () => {
  const { orch, cfg } = makeOrchestrator();
  const ctx = makeEventCtx();
  attachOrchestrator(ctx, orch, () => cfg);
  const agent = makeAgent();
  orch.beginTurn(agent, TASK, 1);
  ctx.fire("agent/disposed", { agent });
  assert.equal(orch.stateFor(agent.id), null);
  assert.equal(orch.listStates().length, 0);
});

test("attachOrchestrator: disabled config ignores events", () => {
  const cfg = makeCfg();
  cfg.modules.orchestrator = false;
  const orch = createOrchestrator(makeCtx(), () => cfg, makeTelemetry());
  const ctx = makeEventCtx();
  attachOrchestrator(ctx, orch, () => cfg);
  const agent = makeAgent();
  ctx.fire("agent/inbox/claimed", { agent, message: { role: "user", content: TASK }, turn: 1 });
  assert.equal(orch.stateFor(agent.id), null);
});
