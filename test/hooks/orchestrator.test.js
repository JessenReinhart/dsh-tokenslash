// test/hooks/orchestrator.test.js
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ORCHESTRATOR_SECTION,
  ORCHESTRATOR_ORDER,
  createOrchestrator,
  attachOrchestrator,
  parseModelRef,
  messageText,
  userPinnedModel,
  workerPrompt,
} from "../../lib/hooks/orchestrator.js";
import {
  classifyStep,
  classifyStepWithJev,
  ROUTE_REASON,
} from "../../lib/hooks/route-classifier.js";

const BASELINE = Object.freeze({ provider: "test", model: "base" });
const WORKER = Object.freeze({ provider: "test", model: "cheap" });

function makeAgent(id = "a1") {
  let current = { ...BASELINE };
  const selected = [];
  const agent = {
    id,
    model: {
      current: () => current,
      select: (sel) => {
        selected.push(sel);
        current = sel;
      },
    },
    steered: [],
    steer: async (msg) => { agent.steered.push(msg); },
  };
  agent.selected = selected;
  agent.setCurrent = (sel) => { current = sel; };
  return agent;
}

function makeConfig(over = {}) {
  return {
    enabled: true,
    modules: { orchestrator: true, orchestratorJevFallback: false },
    orchestrator: {
      plannerModel: "test/base",
      executorModel: "test/cheap",
      plannerEffort: "",
      executorEffort: "",
      workerStepCap: 3,
      ...(over.orchestrator || {}),
    },
    ...over,
  };
}

function makeOrchestrator(config = makeConfig(), telemetry = null) {
  const ctx = { logger: { info: () => {}, warn: () => {} } };
  return createOrchestrator(ctx, () => config, telemetry);
}

// ---------------------------------------------------------------- parseModelRef
test("parseModelRef: provider/model, bare with fallback, bare without fallback, empty", () => {
  assert.deepEqual(parseModelRef("a/b"), { provider: "a", model: "b" });
  assert.deepEqual(parseModelRef("solo", "p"), { provider: "p", model: "solo" });
  assert.deepEqual(parseModelRef("solo"), { model: "solo" });
  assert.equal(parseModelRef(""), null);
  assert.equal(parseModelRef(null), null);
});

test("messageText: string, content array, text field", () => {
  assert.equal(messageText("hi"), "hi");
  assert.equal(messageText({ content: [{ type: "text", text: "a" }, { type: "text", text: "b" }] }), "a\nb");
  assert.equal(messageText({ text: "t" }), "t");
  assert.equal(messageText(null), "");
});

test("userPinnedModel detects explicit model pins", () => {
  assert.equal(userPinnedModel("@gpt-4o do this"), true);
  assert.equal(userPinnedModel("@/x no"), false);
  assert.equal(userPinnedModel("no pin here"), false);
});

// ---------------------------------------------------------------- classifier
test("classifyStep: disabled module routes to brain", () => {
  const r = classifyStep({ enabled: false, workerConfigured: true, userText: "run the tests" });
  assert.equal(r.route, "brain");
  assert.equal(r.reason, ROUTE_REASON.DISABLED);
});

test("classifyStep: no worker model configured routes to brain", () => {
  const r = classifyStep({ enabled: true, workerConfigured: false, userText: "run the tests" });
  assert.equal(r.route, "brain");
  assert.equal(r.reason, ROUTE_REASON.NO_WORKER);
});

test("classifyStep: design/decision intent stays on the brain", () => {
  const r = classifyStep({ enabled: true, workerConfigured: true, userText: "should we design the schema this way?" });
  assert.equal(r.route, "brain");
  assert.equal(r.reason, ROUTE_REASON.STEP_DECISION);
});

test("classifyStep: stop intent stays on the brain", () => {
  const r = classifyStep({ enabled: true, workerConfigured: true, userText: "stop, cancel that" });
  assert.equal(r.route, "brain");
  assert.equal(r.reason, ROUTE_REASON.STOP_INTENT);
});

test("classifyStep: rote worker intent routes to the worker", () => {
  const r = classifyStep({ enabled: true, workerConfigured: true, userText: "run the tests and format the files" });
  assert.equal(r.route, "worker");
  assert.equal(r.reason, ROUTE_REASON.STEP_DECISION);
});

test("classifyStep: bare continue after a tool result routes to the worker", () => {
  const r = classifyStep({
    enabled: true, workerConfigured: true, userText: "continue",
    lastObsKind: "tool-result",
  });
  assert.equal(r.route, "worker");
  assert.equal(r.reason, ROUTE_REASON.STEP_TOOL_FOLLOW);
});

test("classifyStep: empty text after a tool result routes follow-through to the worker", () => {
  const r = classifyStep({
    enabled: true, workerConfigured: true, userText: "",
    lastObsKind: "tool-result",
  });
  assert.equal(r.route, "worker");
  assert.equal(r.reason, ROUTE_REASON.STEP_TOOL_FOLLOW);
});

test("classifyStep: friction bounces a follow-through back to the brain", () => {
  const r = classifyStep({
    enabled: true, workerConfigured: true, userText: "continue",
    lastObsKind: "tool-result", failureStreak: 2,
  });
  assert.equal(r.route, "brain");
  assert.equal(r.reason, ROUTE_REASON.STEP_FRICTION);
});

test("classifyStep: worker streak cap bounces to the brain", () => {
  const r = classifyStep({
    enabled: true, workerConfigured: true, userText: "continue",
    lastObsKind: "tool-result", workerStreak: 3, workerStepCap: 3,
  });
  assert.equal(r.route, "brain");
  assert.equal(r.reason, ROUTE_REASON.STEP_WORK_STREAK);
});

test("classifyStep: ambiguous text returns unsure (defaults to brain without Jev)", async () => {
  const r = classifyStep({ enabled: true, workerConfigured: true, userText: "hm" });
  assert.equal(r.route, "unsure");
  // Jev fallback: no client -> brain, never throws.
  assert.equal(await classifyStepWithJev(null, "hm"), "brain");
  assert.equal(await classifyStepWithJev(() => ({ classifyStep: async () => "worker" }), "run"), "worker");
  assert.equal(await classifyStepWithJev(() => ({ classifyStep: async () => { throw new Error("down"); } }), "run"), "brain");
});

test("classifyStep: stickiness keeps the live route on ambiguous steps", () => {
  const r = classifyStep({
    enabled: true, workerConfigured: true, userText: "and?",
    currentRoute: "worker", sticky: true,
  });
  assert.equal(r.route, "worker");
  assert.equal(r.reason, ROUTE_REASON.STICKY);
});

test("classifyStep: a pinned model stays on the brain", () => {
  const r = classifyStep({ enabled: true, workerConfigured: true, userText: "@test/base do everything" });
  assert.equal(r.route, "brain");
  assert.equal(r.reason, ROUTE_REASON.USER_PIN);
});

// ---------------------------------------------------------------- router wiring
test("beginTurn: disabled config returns null", () => {
  const orch = makeOrchestrator({ enabled: false, modules: { orchestrator: false }, orchestrator: {} });
  const agent = makeAgent();
  assert.equal(orch.beginTurn(agent, "run the tests", 1), null);
});

test("beginTurn: rote task routes to the worker and selects the cheap model", () => {
  const orch = makeOrchestrator();
  const agent = makeAgent();
  const s = orch.beginTurn(agent, "run the tests and format the files", 1);
  assert.equal(s.route, "worker");
  assert.deepEqual(agent.selected[agent.selected.length - 1], WORKER);
});

test("beginTurn: design task stays on the brain", () => {
  const orch = makeOrchestrator();
  const agent = makeAgent();
  const s = orch.beginTurn(agent, "should we design the orchestrator around steps or turns?", 1);
  assert.equal(s.route, "brain");
});

test("beginTurn: no worker model configured keeps every step on the brain", () => {
  const orch = makeOrchestrator(makeConfig({ orchestrator: { executorModel: "" } }));
  const agent = makeAgent();
  const s = orch.beginTurn(agent, "run the tests and format the files", 1);
  assert.equal(s.route, "brain");
});

test("gateTool: never denies, in any route", async () => {
  const orch = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, "run the tests and format the files", 1);
  assert.equal(await orch.gateTool(agent, "edit"), null);
  assert.equal(await orch.gateTool(agent, "pwsh"), null);
  assert.equal(await orch.gateTool(agent, "anything_new"), null);
});

test("decorateAssembly: adds the worker section only on worker steps, never filters tools", () => {
  const orch = makeOrchestrator();
  const agent = makeAgent();
  const assembly = { tools: [{ name: "edit" }, { name: "read" }], sections: [] };

  orch.beginTurn(agent, "should we design this?", 1);
  const brainAssembly = orch.decorateAssembly(agent, assembly);
  assert.equal(brainAssembly, assembly, "brain steps get no orchestrator section");

  orch.beginTurn(agent, "run the tests and format the files", 2);
  const workerAssembly = orch.decorateAssembly(agent, assembly);
  assert.notEqual(workerAssembly, assembly);
  assert.deepEqual(workerAssembly.tools, assembly.tools, "tools are never stripped");
  const section = workerAssembly.sections.find((x) => x.name === ORCHESTRATOR_SECTION);
  assert.ok(section, "worker section present");
  assert.equal(section.order, ORCHESTRATOR_ORDER);
  assert.match(section.text, /WORKER/);
});

test("workerPrompt: constrained rote instruction with the NEEDS-BRAIN escape", () => {
  const p = workerPrompt();
  assert.match(p, /routed to the cheap WORKER model/);
  assert.match(p, /NEEDS-BRAIN/);
});

test("routeStep: a tool-result follow-through keeps routing to the worker until the streak cap", async () => {
  const orch = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, "run the tests and format the files", 1);
  const s = orch.stateFor(agent.id);
  s.lastObsKind = "tool-result";
  s.workerStreak = 1;

  const r = await orch.routeStep(agent, "continue", 1);
  assert.equal(r.route, "worker");
  assert.equal(orch.stateFor(agent.id).workerStreak, 2);

  // Push current-route stickiness away and hit the cap.
  s.workerStreak = 2;
  const capped = await orch.routeStep(agent, "continue", 1);
  assert.equal(capped.route, "worker");
  assert.equal(orch.stateFor(agent.id).workerStreak, 3);
  const after = await orch.routeStep(agent, "continue", 1);
  assert.equal(after.route, "brain", "streak cap bounces to the brain");
});

test("routeStep: friction counts and bounces to the brain", async () => {
  const orch = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, "run the tests and format the files", 1);
  const s = orch.stateFor(agent.id);
  s.lastObsKind = "tool-result";

  const failing = { name: "pwsh", args: { command: "npm test" } };
  const failed = { ok: false, content: "[exit code: 1] tests failed" };
  orch.observeToolResult(agent, failing, failed);
  assert.equal(s.failureStreak, 1);
  orch.observeToolResult(agent, failing, failed);
  assert.equal(s.failureStreak, 2, "identical repeated failure raises the streak");

  const r = await orch.routeStep(agent, "continue", 1);
  assert.equal(r.route, "brain");
  assert.equal(r.reason, ROUTE_REASON.STEP_FRICTION);
  assert.equal(orch.stateFor(agent.id).escalations, 1);
});

test("noteAssistantText: NEEDS-BRAIN on a worker step escalates", () => {
  const orch = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, "run the tests and format the files", 1);
  const s = orch.stateFor(agent.id);
  orch.noteAssistantText(agent.id, "This needs architectural judgment.\nNEEDS-BRAIN");
  assert.equal(s.escalations, 1);
  assert.equal(s.lastObsKind, "assistant-text");
});

test("requestReview: mid-work message takes the brain and clears friction", () => {
  const orch = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, "run the tests and format the files", 1);
  const s = orch.stateFor(agent.id);
  s.failureStreak = 2;
  assert.equal(orch.requestReview(agent, "wait, explain what happened"), true);
  assert.equal(s.route, "brain");
  assert.equal(s.failureStreak, 0);
});

test("onTurnStopping: restores the baseline and records routing stats", () => {
  const seen = [];
  const telemetry = { recordOrchestrator: (event, meta) => seen.push([event, meta]) };
  const orch = makeOrchestrator(makeConfig(), telemetry);
  const agent = makeAgent();
  orch.beginTurn(agent, "run the tests and format the files", 7);
  assert.equal(agent.model.current().model, "cheap");
  orch.onTurnStopping(agent, 7, {});
  assert.equal(agent.model.current().model, "base", "baseline restored");
  const finished = seen.find(([e]) => e === "finished");
  assert.ok(finished, "finished recorded");
  assert.equal(finished[1].routedToWorker, 1);
  assert.equal(finished[1].sessionId, agent.id);
});

test("snapshot and listStates report routes", () => {
  const orch = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, "run the tests and format the files", 3);
  const snap = orch.snapshot(agent.id);
  assert.equal(snap.route, "worker");
  assert.equal(snap.turn, 3);
  const listed = orch.listStates();
  assert.equal(listed.length, 1);
  assert.equal(listed[0].agentId, agent.id);
  assert.equal(listed[0].route, "worker");
});

// ---------------------------------------------------------------- attach wiring
function makeCtx() {
  const handlers = new Map();
  return {
    handlers,
    logger: { info: () => {}, warn: () => {} },
    on(event, listener) {
      handlers.set(event, listener);
      return () => handlers.delete(event);
    },
  };
}

function fire(ctx, event, ...args) {
  const handler = ctx.handlers.get(event);
  assert.ok(handler, `handler registered for ${event}`);
  return handler(...args);
}

test("attachOrchestrator: inbox claimed routes the first step, disabled ignores everything", async () => {
  const ctx = makeCtx();
  const orch = makeOrchestrator();
  attachOrchestrator(ctx, orch, () => makeConfig());
  const agent = makeAgent();
  fire(ctx, "agent/inbox/claimed", { agent, message: { content: "run the tests and format the files" }, turn: 1 }, () => {});
  assert.equal(orch.stateFor(agent.id).route, "worker");

  // Tool result + next claim: follow-through stays on the worker.
  fire(ctx, "tools/post-execute", { agent, name: "pwsh", args: {} }, { ok: true }, () => ({ kind: "accept" }));
  fire(ctx, "agent/inbox/claimed", { agent, message: { content: "continue" }, turn: 1 }, () => {});
  await new Promise((r) => setImmediate(r));
  assert.equal(orch.stateFor(agent.id).route, "worker");

  const ctx2 = makeCtx();
  const disabled = makeOrchestrator({ enabled: true, modules: { orchestrator: false }, orchestrator: { executorModel: "test/cheap" } });
  attachOrchestrator(ctx2, disabled, () => ({ enabled: true, modules: { orchestrator: false }, orchestrator: { executorModel: "test/cheap" } }));
  const agent2 = makeAgent("a2");
  fire(ctx2, "agent/inbox/claimed", { agent: agent2, message: { content: "run the tests" }, turn: 1 }, () => {});
  assert.equal(disabled.stateFor(agent2.id), null, "disabled: no state created");
});

test("attachOrchestrator: inserted message takes the brain; own steers ignored by inserted", () => {
  const ctx = makeCtx();
  const orch = makeOrchestrator();
  attachOrchestrator(ctx, orch, () => makeConfig());
  const agent = makeAgent();
  fire(ctx, "agent/inbox/claimed", { agent, message: { content: "run the tests and format the files" }, turn: 1 }, () => {});
  assert.equal(orch.stateFor(agent.id).route, "worker");

  fire(ctx, "agent/inbox/inserted", { agent, message: { content: "hey, wait", source: { kind: "tokenslash-orchestrator" } } }, () => {});
  assert.equal(orch.stateFor(agent.id).route, "worker", "own message ignored");

  fire(ctx, "agent/inbox/inserted", { agent, message: { content: "actually, reconsider" } }, () => {});
  assert.equal(orch.stateFor(agent.id).route, "brain", "real user message takes the brain");
});

test("attachOrchestrator: turn-stopping restores baseline; disposed drops state", () => {
  const ctx = makeCtx();
  const orch = makeOrchestrator();
  attachOrchestrator(ctx, orch, () => makeConfig());
  const agent = makeAgent();
  fire(ctx, "agent/inbox/claimed", { agent, message: { content: "run the tests and format the files" }, turn: 1 }, () => {});
  fire(ctx, "agent/turn-stopping", { agent, turn: 1, signal: {} });
  assert.equal(agent.model.current().model, "base");
  assert.equal(orch.stateFor(agent.id).route, null);
  fire(ctx, "agent/disposed", { agent });
  assert.equal(orch.stateFor(agent.id), null);
});

test("orchestrator: per-session toggle gates routing without touching the global flag", () => {
  const cfg = makeConfig();
  const orch = makeOrchestrator(cfg);
  const agent = makeAgent();
  assert.equal(orch.isActive(agent.id), true);
  assert.equal(orch.getSessionEnabled(agent.id), null);

  orch.setSessionEnabled(agent.id, false);
  assert.equal(orch.getSessionEnabled(agent.id), false);
  assert.equal(orch.isActive(agent.id), false, "per-session off overrides the global flag");

  orch.setSessionEnabled(agent.id, true);
  assert.equal(orch.isActive(agent.id), true);

  orch.setSessionEnabled(agent.id, null);
  assert.equal(orch.getSessionEnabled(agent.id), null);
  assert.equal(orch.isActive(agent.id), true, "null clears the override");

  const agent2 = makeAgent("other");
  assert.equal(orch.isActive(agent2.id), true, "override is scoped to one session");
});

test("orchestrator: drop clears the per-session toggle", () => {
  const orch = makeOrchestrator();
  const agent = makeAgent();
  orch.setSessionEnabled(agent.id, false);
  orch.drop(agent.id);
  assert.equal(orch.getSessionEnabled(agent.id), null);
  assert.equal(orch.isActive(agent.id), true, "override cleared with the state");
});

test("routeStep: Jev fallback consults the client only for unsure text", async () => {
  const calls = [];
  const jev = () => ({
    classifyStep: async (input) => {
      calls.push(input?.text);
      return "worker";
    },
  });
  const ctx = { logger: { info: () => {}, warn: () => {} } };
  const cfg = makeConfig({ modules: { orchestrator: true, orchestratorJevFallback: true } });
  const orchWithJev = createOrchestrator(ctx, () => cfg, null, jev);
  const agent = makeAgent();

  // Rote text routes by regex alone: Jev never fires.
  await orchWithJev.routeStep(agent, "run the tests and format the files", 1);
  assert.deepEqual(calls, [], "heuristics short-circuit Jev");

  // Unplaceable text falls back to Jev and honors a worker answer.
  const { route, reason } = await orchWithJev.routeStep(agent, "hm", 2);
  assert.equal(calls.length, 1);
  assert.equal(route, "worker");
  assert.equal(reason, "jev-worker");

  // Jev disabled: unsure text defaults to the brain without a call.
  const noJev = createOrchestrator(ctx, () => makeConfig(), null, null);
  const { route: r2, reason: r2reason } = await noJev.routeStep(makeAgent("x"), "hm", 1);
  assert.equal(r2, "brain");
  assert.equal(r2reason, "jev-brain");
});

test("orchestrator: friction tracks identical exit codes and absorbs distinct noise", () => {
  const orch = makeOrchestrator();
  const agent = makeAgent();
  orch.beginTurn(agent, "run the tests and format the files", 1);
  const s = orch.stateFor(agent.id);
  const failing = { name: "pwsh", args: { command: "npm test" } };
  const failed = { ok: false, content: "[exit code: 1] tests failed" };

  orch.observeToolResult(agent, failing, failed);
  assert.equal(s.failureStreak, 1, "same command failing counts");
  orch.observeToolResult(agent, failing, failed);
  assert.equal(s.failureStreak, 2, "identical repeat raises the streak");

  const passing = { name: "pwsh", args: { command: "npm test" } };
  const passed = { ok: true };
  orch.observeToolResult(agent, passing, passed);
  assert.equal(s.failureStreak, 0, "success resets friction");
  assert.equal(s.lastObsKind, "tool-result");
});
