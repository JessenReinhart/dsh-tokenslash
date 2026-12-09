// Orchestrator hook for dsh-tokenslash.
// Per-step brain/worker routing, Antigravity-style:
//   - One conversational owner (the "brain", the user's own model) always speaks to
//     the user. Planning is continuous; there is no plan mode and no approval step.
//   - Steps classified as cheap repetitive work (tool follow-through, formatting,
//     boilerplate edits, verbatim "continue" nudges) run on the "worker", a cheaper
//     configured model. The worker is a general step runner, NOT limited to tool
//     calls.
//   - Nothing is ever denied or aborted. A step classified as worker runs to
//     completion; the NEXT step re-classifies. The user never picks a model per step.
//
// Runtime contract (verified against DSH @deepseek-ai/dsh-agent-loop/src/agent.ts):
//   - preStep() order: inbox.claim() -> model.current() -> tools.resolve() ->
//     assemble() -> agent/pre-step. "agent/inbox/claimed" fires before
//     model.current(), so a select() there affects THIS step. A select() inside
//     "agent/pre-step" or "system-prompt/assemble" affects the NEXT step.
//     "agent/request" rejects provider/model changes.
//   - "agent/turn-stopping" (serial) runs only when turnEnds && inbox.nextStep is
//     empty; steering there queues next-step work so the loop continues in-turn.
//   - assembly.tools / assembly.sections are filterable in "system-prompt/assemble".

import {
  ROUTE_REASON,
  classifyStep,
  classifyStepWithJev,
  userPinnedModel,
} from "./route-classifier.js";

/**
 * Producer-owned source kind for messages this orchestrator injects via agent.steer().
 * DSH format v4 requires it on every spliced message, and the inbox handlers use it
 * to tell our own continuation prompts apart from real user turns.
 */
export const ORCHESTRATOR_SOURCE_KIND = "tokenslash-orchestrator";

export const ORCHESTRATOR_SECTION = "tokenslash-orchestrator";
export const ORCHESTRATOR_ORDER = 20005;

/** Legacy aliases kept so old imports do not explode; the router no longer phases. */
export const PHASE = Object.freeze({ IDLE: "idle", BRAIN: "brain", WORKER: "worker" });
/** @deprecated The router never denies tools; retained for import compatibility. */
export const PLANNER_TOOLS = new Set();
/** @deprecated The router never denies tools; retained for import compatibility. */
export const PLANNER_DENY = new Set();
/** @deprecated No plan markers in the router design. */
export const PLAN_END_MARKER = "";

const FRICTION_TOOLS = /^(pwsh|terminal_send|terminal_open|edit|write|tokenslash_batch)$/;

const MAX_STATES = 200;

function contentToString(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : part?.text ?? part?.content ?? ""))
      .filter((part) => typeof part === "string" && part.length > 0)
      .join("\n");
  }
  if (content && typeof content === "object" && typeof content.text === "string") return content.text;
  return "";
}

export function messageText(message) {
  if (!message) return "";
  if (typeof message === "string") return message;
  return contentToString(message.content) || (typeof message.text === "string" ? message.text : "");
}

/** Parse "provider/model" or bare "model" into a ModelSelection. */
export function parseModelRef(ref, fallbackProvider) {
  const raw = typeof ref === "string" ? ref.trim() : "";
  if (!raw) return null;
  const slash = raw.indexOf("/");
  if (slash > 0) return { provider: raw.slice(0, slash), model: raw.slice(slash + 1) };
  return fallbackProvider ? { provider: fallbackProvider, model: raw } : { model: raw };
}

function sameSelection(a, b) {
  if (!a || !b) return false;
  return a.provider === b.provider
    && a.model === b.model
    && (a.reasoningEffort ?? null) === (b.reasoningEffort ?? null);
}

export { userPinnedModel };

/**
 * Friction: a verification-ish mutating tool that just failed. Kept for escalation
 * routing; never used to deny anything.
 */
export function isFrictionTool(exec) {
  if (!exec?.name) return false;
  if (!FRICTION_TOOLS.test(exec.name)) return false;
  if (exec.name === "pwsh") {
    const cmd = String(exec?.args?.command || "");
    return /\b(test|build|lint|typecheck|tsc|pytest|vitest|jest|npm run|pnpm|yarn|check|verify|compile)\b/i.test(cmd);
  }
  return true;
}

export function isToolFailure(result) {
  const ok = result?.ok ?? result?.success;
  if (ok === false) return true;
  const text = typeof result === "string" ? result : contentToString(result?.content ?? result?.text ?? result);
  return isToolFailureText(text);
}

function isToolFailureText(text) {
  return /\[exit code: [1-9]\d*\]|\b[1-9]\d* (?:failed|failing)\b|\bnot ok\b|\bBUILD FAIL(?:ED|URE)\b|\bAssertionError\b|\bTraceback\b/i.test(String(text || ""));
}

export function extractExitCode(text) {
  const m = /\[exit code: (\d+)\]/.exec(String(text || ""));
  return m ? Number(m[1]) : null;
}

/** Prompt injected on worker steps only; the brain gets no orchestrator section. */
export function workerPrompt() {
  return [
    "[tokenslash orchestrator] Step routed to the cheap WORKER model.",
    "This step is rote work (a tool call, a mechanical edit, formatting, a direct continuation).",
    "Do it now, tersely: make the tool calls or the edit, then report the outcome in one line.",
    "No design decisions, no questions to the user, no plan writing. If the work turns out to",
    "need judgment, say NEEDS-BRAIN on its own line and stop; the next step re-routes.",
  ].join("\n");
}

/**
 * Router state. Event wiring lives in attachOrchestrator; the assemble hook calls
 * decorateAssembly so the worker section lands only on worker steps.
 */
export function createOrchestrator(ctx, configGetter, telemetry, jevClientOrGetter = null) {
  const states = new Map();
  const agents = new Map();
  // Per-session on/off overrides from the composer toggle. Absent = follow the
  // global module flag; false = off for that conversation even when enabled globally.
  const sessionOverrides = new Map();

  const readConfig = () => {
    const cfg = typeof configGetter === "function" ? configGetter() : configGetter;
    return cfg || {};
  };
  const log = (level, msg) => ctx?.logger?.[level]?.(`[tokenslash] orchestrator: ${msg}`);

  function isEnabled(cfg = readConfig()) {
    return Boolean(cfg?.enabled && cfg?.modules?.orchestrator === true);
  }

  /** Composer toggle: override the module flag for one conversation. */
  function setSessionEnabled(agentId, value) {
    if (!agentId) return;
    if (value === null || value === undefined) sessionOverrides.delete(agentId);
    else sessionOverrides.set(agentId, value === true);
  }

  /** Composer toggle readback: true / false when overridden, null when following the global flag. */
  function getSessionEnabled(agentId) {
    if (!agentId || !sessionOverrides.has(agentId)) return null;
    return sessionOverrides.get(agentId) === true;
  }

  /** Effective state for one agent: module on AND not overridden off per session. */
  function isActiveFor(agentId, cfg = readConfig()) {
    if (!isEnabled(cfg)) return false;
    if (!agentId) return true;
    return sessionOverrides.get(agentId) !== false;
  }

  function roleSelection(cfg, role, current) {
    const o = cfg?.orchestrator || {};
    // "brain" = the user's own model unless a plannerModel override is configured.
    const ref = role === "brain" ? o.plannerModel : o.executorModel;
    const effort = role === "brain" ? o.plannerEffort : o.executorEffort;
    const sel = parseModelRef(ref, current?.provider);
    if (!sel) return current || null;
    if (effort) sel.reasoningEffort = effort;
    return sel;
  }

  function hasRole(cfg, role) {
    if (role === "brain") return true;
    const o = cfg?.orchestrator || {};
    const ref = o.executorModel;
    return typeof ref === "string" && ref.trim().length > 0;
  }

  function stateFor(agentId, create = false) {
    if (!agentId) return null;
    let s = states.get(agentId);
    if (!s && create) {
      if (states.size >= MAX_STATES) {
        const oldest = states.keys().next().value;
        states.delete(oldest);
      }
      s = {
        // "brain" | "worker" | null (idle/unrouted)
        route: null,
        baseline: null,
        task: "",
        turn: 0,
        workerStreak: 0,
        failureStreak: 0,
        failureSig: "",
        lastObsKind: "none",
        escalations: 0,
        routedToWorker: 0,
        lastReason: "",
      };
      states.set(agentId, s);
    }
    return s || null;
  }

  function drop(agentId) {
    states.delete(agentId);
    agents.delete(agentId);
    sessionOverrides.delete(agentId);
  }

  function rememberAgent(agent) {
    if (agent?.id) agents.set(agent.id, agent);
    return agent;
  }

  function record(event, meta = {}) {
    try {
      if (typeof telemetry?.recordOrchestrator === "function") telemetry.recordOrchestrator(event, meta);
      else telemetry?.record?.(event, 0, meta);
    } catch {
      // telemetry is best-effort
    }
  }

  /** Select the model that will run THIS step. */
  function selectRoute(agent, role) {
    const cfg = readConfig();
    const current = agent?.model?.current?.() || null;
    const sel = roleSelection(cfg, role, current);
    if (!sel || typeof agent?.model?.select !== "function") return false;
    if (sameSelection(sel, current)) return false;
    try {
      agent.model.select(sel);
      log("info", `select ${role} = ${sel.provider ?? "?"}/${sel.model}`);
      return true;
    } catch (err) {
      log("warn", `select ${role} failed: ${err?.message || err}`);
      return false;
    }
  }

  function restoreBaseline(agent, s) {
    if (!s?.baseline || typeof agent?.model?.select !== "function") return false;
    const current = agent?.model?.current?.() || null;
    if (sameSelection(s.baseline, current)) return false;
    try {
      agent.model.select(s.baseline);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Classify and route the step that is about to run. Called from the
   * inbox/claimed handler (before model.current()), which per the runtime contract
   * makes the selection apply to THIS step.
   */
  async function routeStep(agent, text, turn, { isOwnMessage = false } = {}) {
    const cfg = readConfig();
    if (!isEnabled(cfg) || !agent?.id) return null;
    rememberAgent(agent);
    const s = stateFor(agent.id, true);
    if (!s) return null;

    const trimmed = (text || "").trim();
    const freshTurn = turn !== undefined && s.turn !== turn;
    if (freshTurn) {
      s.turn = turn;
      s.task = trimmed.slice(0, 2000);
      s.workerStreak = 0;
      s.failureStreak = 0;
      s.lastObsKind = "none";
      s.route = null;
      // An aborted turn may have left a role model selected; restore it so the
      // baseline below captures the user's model, not a leaked worker.
      if (s.baseline) restoreBaseline(agent, s);
      s.baseline = agent.model?.current?.() || s.baseline;
    }

    const decision = classifyStep({
      enabled: true,
      workerConfigured: hasRole(cfg, "worker"),
      userText: isOwnMessage ? "" : trimmed,
      isOwnMessage,
      lastObsKind: s.lastObsKind,
      workerStreak: s.workerStreak,
      workerStepCap: Number(cfg?.orchestrator?.workerStepCap) || 0,
      failureStreak: s.failureStreak,
      sticky: true,
      currentRoute: s.route,
    });

    let { route, reason } = decision;
    if (route === "unsure") {
      const fallback = cfg?.modules?.orchestratorJevFallback === true
        ? await classifyStepWithJev(jevClientOrGetter, trimmed)
        : "brain";
      route = fallback;
      reason = fallback === "worker" ? ROUTE_REASON.JEV_WORKER : ROUTE_REASON.JEV_BRAIN;
    }

    applyRoute(agent, s, route, reason);
    return { route, reason, state: s };
  }

  function applyRoute(agent, s, route, reason) {
    if (route === s.route && reason !== ROUTE_REASON.STEP_FRICTION) {
      // Same route; only bookkeeping differs.
    }
    if (route === "worker") {
      if (s.route !== "worker") s.workerStreak = 0;
      s.workerStreak += 1;
      s.routedToWorker += 1;
      record("execute", { turn: s.turn, reason });
    } else {
      if (s.route === "worker" && reason === ROUTE_REASON.STEP_FRICTION) s.escalations += 1;
      s.workerStreak = 0;
      record("plan", { turn: s.turn, reason });
    }
    s.route = route;
    s.lastReason = reason;
    selectRoute(agent, route);
    log("info", `step -> ${route} (${reason})`);
  }

  /** New user turn kept for API compatibility: routes the current step. */
  function beginTurn(agent, text, turn) {
    // beginTurn is synchronous by contract; classification runs synchronously and
    // the Jev fallback resolves in routeStepAsync when needed.
    const cfg = readConfig();
    if (!isEnabled(cfg) || !agent?.id) return null;
    rememberAgent(agent);
    const s = stateFor(agent.id, true);
    if (!s) return null;
    const trimmed = (text || "").trim();
    s.turn = turn;
    s.task = trimmed.slice(0, 2000);
    s.workerStreak = 0;
    s.failureStreak = 0;
    s.lastObsKind = "none";
    if (s.baseline) restoreBaseline(agent, s);
    s.baseline = agent.model?.current?.() || s.baseline;
    if (!trimmed || userPinnedModel(trimmed)) {
      s.route = null;
      return s;
    }
    const decision = classifyStep({
      enabled: true,
      workerConfigured: hasRole(cfg, "worker"),
      userText: trimmed,
      isOwnMessage: false,
      lastObsKind: s.lastObsKind,
      workerStreak: 0,
      workerStepCap: Number(cfg?.orchestrator?.workerStepCap) || 0,
      failureStreak: 0,
      sticky: true,
      currentRoute: null,
    });
    applyRoute(agent, s, decision.route, decision.reason);
    return s;
  }

  /** A user message arrived mid-work: the brain always takes it. */
  function requestReview(agent, text) {
    const s = stateFor(agent?.id);
    if (!s) return false;
    rememberAgent(agent);
    s.workerStreak = 0;
    s.failureStreak = 0;
    s.lastObsKind = "none";
    applyRoute(agent, s, "brain", ROUTE_REASON.STEP_DECISION);
    return true;
  }

  /** Tool result observed: track friction and the observation kind for routing. */
  function observeToolResult(agent, exec, result) {
    const s = stateFor(agent?.id);
    if (!s) return;
    s.lastObsKind = "tool-result";
    if (isFrictionTool(exec) && isToolFailure(result)) {
      const sig = `${exec.name}:${extractExitCode(result) ?? ""}`;
      s.failureStreak = s.failureSig === sig ? s.failureStreak + 1 : 1;
      s.failureSig = sig;
    } else {
      s.failureStreak = 0;
      s.failureSig = "";
    }
  }

  /** Assistant text observed: mark the observation kind; no marker parsing. */
  function noteAssistantText(agentId, text) {
    const s = stateFor(agentId);
    if (!s) return;
    const t = String(text || "").trim();
    if (t) {
      s.lastObsKind = "assistant-text";
      if (/\bNEEDS-BRAIN\b/.test(t) && s.route === "worker") {
        s.escalations += 1;
        s.workerStreak = 0;
        s.lastReason = "needs-brain";
      }
    }
  }

  /**
   * Assemble decoration: the worker section only on worker steps; the brain gets
   * no orchestrator section at all (zero prompt tax on the expensive model).
   */
  function decorateAssembly(agent, assembly) {
    const s = agent?.id ? stateFor(agent.id) : onlyRoutedState();
    if (!s || s.route !== "worker") return assembly;
    const base = assembly && typeof assembly === "object" ? assembly : {};
    const sections = Array.isArray(base.sections) ? base.sections : [];
    return {
      ...base,
      sections: [...sections, { name: ORCHESTRATOR_SECTION, order: ORCHESTRATOR_ORDER, text: workerPrompt() }],
    };
  }

  /** Single routed agent fallback when assemble context carries no agent. */
  function onlyRoutedState() {
    let found = null;
    for (const [, s] of states) {
      if (s.route === "worker") {
        if (found) return null;
        found = s;
      }
    }
    return found;
  }

  /** @deprecated The router never denies; always allow. Kept for call-site compat. */
  async function gateTool() {
    return null;
  }

  /** Kept for API compatibility; friction is now only routing input. */
  function afterStep(agent) {
    return false;
  }

  /** Turn closing: restore the baseline so the next turn starts clean. */
  function onTurnStopping(agent, turn, signal) {
    const s = agent?.id ? stateFor(agent.id) : null;
    if (!s) return undefined;
    if (s.route === "worker") restoreBaseline(agent, s);
    s.route = null;
    record("finished", {
      turn: s.turn,
      sessionId: agent.id,
      routedToWorker: s.routedToWorker,
      escalations: s.escalations,
    });
    return undefined;
  }

  function snapshot(agentId) {
    const s = stateFor(agentId);
    if (!s) return { route: null };
    return {
      route: s.route,
      turn: s.turn,
      workerStreak: s.workerStreak,
      failureStreak: s.failureStreak,
      routedToWorker: s.routedToWorker,
      escalations: s.escalations,
      lastReason: s.lastReason,
      task: s.task ? s.task.slice(0, 160) : "",
    };
  }

  function listStates() {
    return [...states.entries()].map(([agentId, s]) => ({ agentId, ...snapshot(agentId) }));
  }

  return {
    PHASE,
    states,
    isEnabled,
    isActive: isActiveFor,
    getSessionEnabled,
    setSessionEnabled,
    hasRole,
    stateFor,
    drop,
    beginTurn,
    routeStep,
    requestReview,
    observeToolResult,
    noteAssistantText,
    sectionFor: () => workerPrompt(),
    decorateAssembly,
    gateTool,
    afterStep,
    onTurnStopping,
    snapshot,
    listStates,
    restoreBaseline,
  };
}

/**
 * Wire the orchestrator to DSH events. Routing happens in inbox/claimed (select
 * before model.current()); assemble only decorates; nothing denies tools.
 */
export function attachOrchestrator(ctx, orchestrator, configGetter) {
  const offs = [];
  const readConfig = () => (typeof configGetter === "function" ? configGetter() : configGetter) || {};

  const on = (event, listener) => {
    try {
      const off = ctx.on(event, listener);
      if (typeof off === "function") offs.push(off);
    } catch (err) {
      ctx?.logger?.warn?.(`[tokenslash] orchestrator: event ${event} unavailable: ${err?.message || err}`);
    }
  };
  const enabled = (agentId = null) => orchestrator.isActive(agentId, readConfig());

  // Whether a claimed step belongs to this conversation. Handlers for OTHER
  // conversations pass through untouched, so one agent's routing never leaks into
  // another chat.
  const eventAgentId = (payload = {}) => payload?.agent?.id ?? payload?.sessionId ?? payload?.session?.id ?? null;

  const isOwnMessage = (message) => message?.source?.kind === ORCHESTRATOR_SOURCE_KIND;

  // Step router: claim fires before model.current(), so select() here picks the
  // model for THIS step.
  on("agent/inbox/claimed", (payload = {}, next) => {
    try {
      const { agent, message, turn } = payload;
      if (enabled(agent?.id) && agent?.id) {
        const own = isOwnMessage(message);
        const text = own ? "" : messageText(message);
        const p = orchestrator.routeStep(agent, text, turn, { isOwnMessage: own });
        if (p && typeof p.catch === "function") {
          p.catch((err) => ctx?.logger?.warn?.(`[tokenslash] orchestrator: route error: ${err?.message || err}`));
        }
      }
    } catch (err) {
      ctx?.logger?.warn?.(`[tokenslash] orchestrator: inbox/claimed error: ${err?.message || err}`);
    }
    return typeof next === "function" ? next() : undefined;
  });

  // Mid-work user message: the brain takes the next step.
  on("agent/inbox/inserted", (payload = {}, next) => {
    try {
      const { agent, message } = payload;
      if (enabled(agent?.id) && agent?.id && !isOwnMessage(message)) {
        orchestrator.requestReview(agent, messageText(message));
      }
    } catch (err) {
      ctx?.logger?.warn?.(`[tokenslash] orchestrator: inbox/inserted error: ${err?.message || err}`);
    }
    return typeof next === "function" ? next() : undefined;
  });

  // Tool results: friction + observation kind feed the next classification.
  on("tools/post-execute", (exec, result, next) => {
    try {
      if (enabled(exec?.agent?.id) && exec?.agent?.id) {
        orchestrator.observeToolResult(exec.agent, exec, result);
      }
    } catch (err) {
      ctx?.logger?.warn?.(`[tokenslash] orchestrator: post-execute error: ${err?.message || err}`);
    }
    return typeof next === "function" ? next() : { kind: "accept" };
  });

  // Assistant text: NEEDS-BRAIN escalation signal.
  on("session/event", (session, event) => {
    try {
      if (event?.type !== "assistant/message") return;
      const agentId = session?.id ?? session?.sessionId;
      if (!agentId || !enabled(agentId)) return;
      orchestrator.noteAssistantText(agentId, messageText(event?.data?.message));
    } catch {
      // never interfere with session dispatch
    }
  });

  // Turn closing: restore baseline and finish.
  on("agent/turn-stopping", (payload = {}) => {
    try {
      if (!enabled(payload?.agent?.id) || !payload?.agent?.id) return undefined;
      return orchestrator.onTurnStopping(payload.agent, payload.turn, payload.signal);
    } catch (err) {
      ctx?.logger?.warn?.(`[tokenslash] orchestrator: turn-stopping error: ${err?.message || err}`);
      return undefined;
    }
  });

  on("agent/disposed", (payload = {}) => {
    if (payload?.agent?.id) orchestrator.drop(payload.agent.id);
  });

  return () => {
    for (const off of offs.splice(0)) {
      try {
        off();
      } catch {
        // ignore
      }
    }
  };
}

export default createOrchestrator;
