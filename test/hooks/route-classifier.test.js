// test/hooks/route-classifier.test.js
// Pure-function coverage for the per-step router classifier. The orchestrator
// wiring tests live in orchestrator.test.js; this file pins classifyStep's
// decision boundaries on its own.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  classifyStep,
  classifyStepWithJev,
  userPinnedModel,
  ROUTE_REASON,
} from "../../lib/hooks/route-classifier.js";

const base = { enabled: true, workerConfigured: true, userText: "" };

test("route-classifier: disabled module pins the brain", () => {
  const r = classifyStep({ ...base, enabled: false, userText: "run the tests" });
  assert.equal(r.route, "brain");
  assert.equal(r.reason, ROUTE_REASON.DISABLED);
});

test("route-classifier: no worker model configured pins the brain", () => {
  const r = classifyStep({ ...base, workerConfigured: false, userText: "run the tests" });
  assert.equal(r.route, "brain");
  assert.equal(r.reason, ROUTE_REASON.NO_WORKER);
});

test("route-classifier: design/decision keywords stay on the brain", () => {
  for (const text of [
    "should we design the schema this way?",
    "which approach is better, A or B?",
    "why does this fail? explain the trade off",
    "recommend a plan for the migration",
  ]) {
    const r = classifyStep({ ...base, userText: text });
    assert.equal(r.route, "brain", text);
    assert.equal(r.reason, ROUTE_REASON.STEP_DECISION, text);
  }
});

test("route-classifier: rote worker keywords route to the worker", () => {
  for (const text of [
    "run the tests and format the files",
    "rename all the variables and apply the lint fixes",
    "batch update every import across the repo",
  ]) {
    const r = classifyStep({ ...base, userText: text });
    assert.equal(r.route, "worker", text);
    assert.equal(r.reason, ROUTE_REASON.STEP_DECISION, text);
  }
});

test("route-classifier: stop intent pins the brain even after a tool result", () => {
  const r = classifyStep({
    ...base, userText: "stop, cancel that", lastObsKind: "tool-result",
  });
  assert.equal(r.route, "brain");
  assert.equal(r.reason, ROUTE_REASON.STOP_INTENT);
});

test("route-classifier: bare continue after a tool result routes to the worker", () => {
  const r = classifyStep({ ...base, userText: "continue", lastObsKind: "tool-result" });
  assert.equal(r.route, "worker");
  assert.equal(r.reason, ROUTE_REASON.STEP_TOOL_FOLLOW);
});

test("route-classifier: empty text after a tool result is a follow-through", () => {
  const r = classifyStep({ ...base, userText: "", lastObsKind: "tool-result" });
  assert.equal(r.route, "worker");
  assert.equal(r.reason, ROUTE_REASON.STEP_TOOL_FOLLOW);
});

test("route-classifier: empty text with no observation is unsure", () => {
  const r = classifyStep({ ...base, userText: "", lastObsKind: "none" });
  assert.equal(r.route, "unsure");
  assert.equal(r.reason, ROUTE_REASON.DEFAULT_BRAIN);
});

test("route-classifier: friction streak bounces a follow-through to the brain", () => {
  const r = classifyStep({
    ...base, userText: "continue", lastObsKind: "tool-result", failureStreak: 2,
  });
  assert.equal(r.route, "brain");
  assert.equal(r.reason, ROUTE_REASON.STEP_FRICTION);
});

test("route-classifier: worker streak cap bounces to the brain", () => {
  const r = classifyStep({
    ...base, userText: "continue", lastObsKind: "tool-result",
    workerStreak: 3, workerStepCap: 3,
  });
  assert.equal(r.route, "brain");
  assert.equal(r.reason, ROUTE_REASON.STEP_WORK_STREAK);
});

test("route-classifier: streak cap of zero means unlimited worker steps", () => {
  const r = classifyStep({
    ...base, userText: "continue", lastObsKind: "tool-result",
    workerStreak: 99, workerStepCap: 0,
  });
  assert.equal(r.route, "worker");
});

test("route-classifier: stickiness keeps the live route on ambiguous text", () => {
  const r = classifyStep({
    ...base, userText: "and?", currentRoute: "worker", sticky: true,
  });
  assert.equal(r.route, "worker");
  assert.equal(r.reason, ROUTE_REASON.STICKY);
});

test("route-classifier: stickiness off lets ambiguous text fall to unsure", () => {
  const r = classifyStep({
    ...base, userText: "and?", currentRoute: "worker", sticky: false,
  });
  assert.equal(r.route, "unsure");
  assert.equal(r.reason, ROUTE_REASON.DEFAULT_BRAIN);
});

test("route-classifier: an explicit model pin keeps the brain", () => {
  const r = classifyStep({ ...base, userText: "@test/base do everything" });
  assert.equal(r.route, "brain");
  assert.equal(r.reason, ROUTE_REASON.USER_PIN);
});

test("userPinnedModel: bare @handle counts, email-ish text does not", () => {
  assert.equal(userPinnedModel("@gpt-4o do this"), true);
  assert.equal(userPinnedModel("use @deepseek-chat"), true);
  assert.equal(userPinnedModel("mail me at home@example.com"), false);
  assert.equal(userPinnedModel("no pin here"), false);
});

test("classifyStepWithJev: null client resolves to brain, never throws", async () => {
  assert.equal(await classifyStepWithJev(null, "run"), "brain");
  assert.equal(await classifyStepWithJev(undefined, "run"), "brain");
});

test("classifyStepWithJev: worker answer passes through, anything else is brain", async () => {
  const worker = () => ({ classifyStep: async () => "worker" });
  const brain = () => ({ classifyStep: async () => "brain" });
  const junk = () => ({ classifyStep: async () => "maybe" });
  assert.equal(await classifyStepWithJev(worker, "run the tests"), "worker");
  assert.equal(await classifyStepWithJev(brain, "run the tests"), "brain");
  assert.equal(await classifyStepWithJev(junk, "run the tests"), "brain");
});

test("classifyStepWithJev: a throwing client resolves to brain", async () => {
  const boom = () => ({ classifyStep: async () => { throw new Error("endpoint down"); } });
  assert.equal(await classifyStepWithJev(boom, "run the tests"), "brain");
});

test("classifyStepWithJev: a client without classifyStep resolves to brain", async () => {
  assert.equal(await classifyStepWithJev(() => ({}), "run the tests"), "brain");
});
