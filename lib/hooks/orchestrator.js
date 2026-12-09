// Orchestrator hook for dsh-tokenslash
// Antigravity-style planner/executor split inside ONE turn:
//   planning (read-only, planner model) -> executor model edits files, runs builds/tests
//   hand-back on friction: verification failing twice, interface mismatch, unsettled design
//   progress review on long tasks (cadence) and when the user messages mid-work
//   questions/reviews answered by the planner; the user never picks the model per step
//
// Runtime contract (verified against DSH @deepseek-ai/dsh-agent-loop/src/agent.ts):
//   - preStep() order: inbox.claim() -> model.current() -> tools.resolve() -> assemble() -> agent/pre-step.
//     "agent/inbox/claimed" fires before model.current(), so a select() there affects THIS step.
//     A select() inside "agent/pre-step" or "system-prompt/assemble" affects the NEXT step.
//     "agent/request" rejects provider/model changes.
//   - "agent/turn-stopping" (serial) runs only when turnEnds && inbox.nextStep is empty; steering
//     there queues next-step work, so the loop continues inside the same turn.
//   - assembly.tools / assembly.sections are filterable in "system-prompt/assemble" (waterfall).

import { classifyPlannerTool } from "./safety.js";

/**
 * Producer-owned source kind for messages this orchestrator injects via agent.steer().
 * DSH format v4 requires it on every spliced message, and the inbox handlers use it to
 * tell our own continuation prompts apart from real user turns.
 */
export const ORCHESTRATOR_SOURCE_KIND = "tokenslash-orchestrator";

export const PHASE = Object.freeze({
  IDLE: "idle",
  PLANNING: "planning",
  EXECUTING: "executing",
  HANDOFF: "handoff", // planner repairing the plan after friction
  REVIEW: "review",   // planner reviewing progress or answering a question
});

export const ORCHESTRATOR_SECTION = "tokenslash-orchestrator";
export const ORCHESTRATOR_ORDER = 20005;
export const PLAN_END_MARKER = "<!-- plan-complete -->";

/** Tools the planner may use: read-only, no side effects. */
export const PLANNER_TOOLS = new Set([
  "read",
  "read_image",
  "glob",
  "grep",
  "tokenslash_index",
  "tokenslash_peek",
  "tokenslash_batch",
  "tokenslash_diagnose",
  "tokenslash_triage",
  "list_agents",
  "job_list",
  "job_output",
  "schedule_list",
  "schedule_view",
  "get_goal",
  "session_search",
  "session_event_search",
  "session_event_read",
  "session_trace",
  "session_event_trace",
  "web_fetch",
  "cordis_inspect_list",
  "cordis_inspect_query",
  "list_subagent_models",
  "load_workspace_dependencies",
  "wait_agent",
  "ask_user_question",
  "skill",
  "working_directory",
  "terminal_list",
  "terminal_read",
  "team_task_get",
  "team_task_list",
  "plugin_market",
  "todo_write",
  "genui_html",
  "present",
]);

/** Tools that are always denied during planner phases. */
export const PLANNER_DENY = new Set([
  "edit",
  "write",
  "pwsh",
  "terminal_open",
  "terminal_send",
  "terminal_signal",
  "terminal_close",
  "subagent",
  "subagent_fork",
  "workflow",
  "job_kill",
  "schedule_create",
  "schedule_edit",
  "team_task_create",
  "team_task_update",
  "plugin_manager",
  "send_message",
  "create_goal",
  "update_goal",
]);

/** Tools whose failure twice in a row counts as execution friction. */
const FRICTION_TOOLS = /^(pwsh|terminal_send|terminal_open|edit|write|tokenslash_batch)$/;
const VERIFICATION_COMMAND = /\b(test|build|lint|typecheck|tsc|pytest|vitest|jest|npm run|pnpm|yarn|check|verify|compile)\b/i;
const FAILURE_TEXT = /\[exit code: [1-9]\d*\]|\b[1-9]\d* (?:failed|failing)\b|\bnot ok\b|\bBUILD FAIL(?:ED|URE)\b|\bAssertionError\b|\bTraceback\b|\borchestrator:/i;
const STOP_INTENT = /\b(stop|halt|pause|cancel|never ?mind|don'?t continue|do not continue|leave it)\b/i;

const MAX_STATES = 200;
const MAX_PLAN_CHARS = 6000;
const MAX_NOTE_CHARS = 1200;
const MAX_NUDGES = 2;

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

/** The user explicitly pinned a model: do not orchestrate this turn. */
export function userPinnedModel(text) {
  return /\b(?:use|using|switch to|run on|stay on)\s+(?:the\s+)?(?:model|provider)\b/i.test(text || "");
}

/** Heuristic "this is an implementation task", used when a real classifier is unavailable. */
export function looksLikeImplementationTask(text) {
  const t = (text || "").trim();
  if (t.length < 40) return false;
  const lower = t.toLowerCase();
  if (/^(what|why|how|when|who|where|explain|describe|summari[sz]e|compare|review|is |are |does |do |can |should |list )/.test(lower)) {
    if (lower.endsWith("?") || !/\b(implement|add|fix|refactor|build|create|write|change|update|migrate|rename|remove|replace)\b/.test(lower)) {
      return false;
    }
  }
  const verb = /\b(implement|add|create|build|write|fix|refactor|migrate|rename|remove|replace|update|change|integrate|wire|support|extend|port|convert|restructure|ensure|set ?up|scaffold|polish|harden)\b/;
  const noun = /\b(feature|bug|test|endpoint|route|hook|plugin|module|function|component|schema|config|api|ui|cli|workflow|orchestrator)\b/;
  return verb.test(lower) || noun.test(lower);
}

export function isFrictionTool(exec) {
  if (!exec?.name) return false;
  if (!FRICTION_TOOLS.test(exec.name)) return false;
  if (/^pwsh|^terminal/.test(exec.name)) {
    const args = exec.args;
    const cmd = typeof args === "string" ? args : args?.command || args?.cmd || args?.text || "";
    return VERIFICATION_COMMAND.test(String(cmd || ""));
  }
  return true;
}

export function isToolFailure(result) {
  if (!result) return false;
  if (result.isError === true || result.ok === false) return true;
  if (result.error) return true;
  const code = result.exitCode ?? result.status;
  if (typeof code === "number" && code !== 0) return true;
  const raw = typeof result === "string"
    ? result
    : result.stderr ?? result.value ?? result.content ?? result.text ?? result.output ?? "";
  const str = typeof raw === "string" ? raw : contentToString(raw);
  return FAILURE_TEXT.test(str);
}

export function extractExitCode(result) {
  const code = result?.exitCode ?? result?.status;
  if (typeof code === "number") return code;
  const raw = typeof result === "string" ? result : result?.stderr ?? result?.value ?? result?.content ?? result?.text ?? "";
  const str = typeof raw === "string" ? raw : contentToString(raw);
  const m = str.match(/\[exit code: (\d+)\]/) || str.match(/exit code:?\s*(\d+)/i);
  return m ? Number(m[1]) : null;
}

/** Planner explicitly asked for a hand-back. */
export function detectHandBack(text) {
  if (!text) return null;
  const marked = text.match(/<!--\s*hand-?back(?::\s*([^>]*?))?\s*-->/i);
  if (marked) return marked[1]?.trim() || "unspecified friction";
  const bare = text.match(/\bHAND[-_ ]?BACK\b[:\s-]*([^\n]{0,160})/i);
  if (bare) return bare[1]?.trim() || "unspecified friction";
  return null;
}

/** Planner completed the plan. */
export function detectPlanComplete(text) {
  if (!text) return false;
  return /<!--\s*plan-(?:complete|ready|done)\s*-->/i.test(text);
}

/** Trim a planner message down to the plan body. */
export function extractPlan(text) {
  const raw = typeof text === "string" ? text : "";
  const idx = raw.search(/<!--\s*plan-(?:complete|ready|done)\s*-->/i);
  const body = (idx >= 0 ? raw.slice(0, idx) : raw).trim();
  return body.length > MAX_PLAN_CHARS ? `${body.slice(0, MAX_PLAN_CHARS)}\n[plan truncated]` : body;
}

export function plannerPrompt({ replanning = null, reviewing = null, plan = "" } = {}) {
  const lines = [];
  lines.push("[tokenslash orchestrator] ORCHESTRATOR MODE ACTIVE. You are the PLANNER right now, not the executor.");
  if (replanning) {
    lines.push(`HAND-BACK from the executor: ${replanning}. Repair the plan below and re-emit it in full.`);
  } else if (reviewing) {
    lines.push(`PROGRESS REVIEW: ${reviewing} Compare what was done against the plan. If it still holds, re-emit it unchanged; otherwise revise it.`);
  }
  lines.push("Your ONLY job this phase: produce the implementation plan. Do not call edit/write/run tools; they are disabled for you.");
  lines.push("Plan format (keep it short):");
  lines.push("1. Goal: one sentence.");
  lines.push("2. Files: paths to create or modify.");
  lines.push("3. Steps: ordered, each verifiable.");
  lines.push("4. Verify: exact commands to run and expected results.");
  lines.push("5. Re-plan triggers: what evidence must send control back to you.");
  lines.push(`You MUST end your response with the marker ${PLAN_END_MARKER} alone on the last line. That marker is the only way control passes to the executor model; without it the session stays read-only.`);
  lines.push("If the task needs a decision from the user, ask ONE question instead of planning; do not emit the marker.");
  if (plan) {
    lines.push("", "Current plan (keep what still holds):", plan);
  }
  return lines.join("\n");
}

export function questionPrompt() {
  return [
    "[tokenslash orchestrator] ORCHESTRATOR MODE ACTIVE. You are the PLANNER. The user asked a question, not for an implementation.",
    "Answer directly and completely using read-only tools. Do not start an implementation plan and do not emit the plan marker.",
  ].join("\n");
}

export function executorPrompt(plan) {
  return [
    "[tokenslash orchestrator] ORCHESTRATOR MODE ACTIVE. You are the EXECUTOR. All your tools are UNLOCKED; edit, run, and verify freely.",
    "The plan below is authoritative. Execute it step by step.",
    "Hand control back to the planner by outputting `<!-- hand-back: <reason> -->` on its own line ONLY when:",
    "- the same verification command fails twice in a row,",
    "- an interface behaves differently than the plan assumed,",
    "- a design choice the plan left unsettled blocks you.",
    "Do not hand back for minor friction; fix it and continue. When the plan is fully verified, stop and summarize what changed and what you verified.",
    "",
    "Plan:",
    plan || "(no plan recorded)",
  ].join("\n");
}

/**
 * Orchestrator state machine. Event wiring lives in attachOrchestrator; the assemble
 * hook calls decorateAssembly so the phase text and the tool filter stay in sync.
 */
export function createOrchestrator(ctx, configGetter, telemetry, jevClientOrGetter = null) {
  const states = new Map();
  /** Per-session cache of Jev classifications for unknown tool names. */
  const gateCache = new Map();
  const agents = new Map(); // agentId -> live Agent handle (for model.select/steer from session events)
  const readConfig = () => (typeof configGetter === "function" ? configGetter() : configGetter) || {};
  const log = (level, msg) => {
    try {
      ctx?.logger?.[level]?.(`[tokenslash] orchestrator: ${msg}`);
    } catch {
      // logging is best-effort
    }
  };

  function isEnabled(cfg = readConfig()) {
    return Boolean(cfg?.enabled && cfg?.modules?.orchestrator === true);
  }

  function roleSelection(cfg, role, current) {
    const o = cfg?.orchestrator || {};
    const ref = role === "planner" ? o.plannerModel : o.executorModel;
    const effort = role === "planner" ? o.plannerEffort : o.executorEffort;
    const sel = parseModelRef(ref, current?.provider);
    if (!sel) return null;
    if (effort) sel.reasoningEffort = effort;
    return sel;
  }

  function hasRole(cfg, role) {
    const o = cfg?.orchestrator || {};
    const ref = role === "planner" ? o.plannerModel : o.executorModel;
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
        phase: PHASE.IDLE,
        baseline: null,
        plan: "",
        lastReason: "",
        reviewNote: "",
        reviewDue: false,
        task: "",
        turn: 0,
        stepInPhase: 0,
        failureStreak: 0,
        failureSig: "",
        handoffs: 0,
        maxHandoffs: 3,
        reviews: 0,
        question: false,
        nudges: 0,
        lastText: "",
      };
      states.set(agentId, s);
    }
    return s || null;
  }

  function drop(agentId) {
    states.delete(agentId);
    agents.delete(agentId);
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

  /** Select the model that will run the NEXT step. */
  function selectRole(agent, role) {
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

  function resetTransient(s) {
    s.stepInPhase = 0;
    s.failureStreak = 0;
    s.failureSig = "";
    s.reviewDue = false;
    s.nudges = 0;
    s.lastText = "";
    s.planSteps = 0;
    s.planCompleteAt = 0;
  }

  /** New user turn: classify and pick the starting role. */
  function beginTurn(agent, text, turn) {
    const cfg = readConfig();
    if (!isEnabled(cfg) || !agent?.id) return null;
    rememberAgent(agent);
    const s = stateFor(agent.id, true);
    if (!s) return null;
    const trimmed = (text || "").trim();
    s.task = trimmed.slice(0, 2000);
    s.turn = turn;
    // An aborted turn ended without finish() (signal.aborted path in onTurnStopping),
    // so the model may still sit on a planner/executor role. Restore it first, else
    // the leaked role model would be captured as this turn's baseline.
    if (s.phase !== PHASE.IDLE && s.baseline) restoreBaseline(agent, s);
    s.baseline = agent.model?.current?.() || s.baseline;
    s.maxHandoffs = Number.isFinite(cfg?.orchestrator?.maxHandoffs) ? cfg.orchestrator.maxHandoffs : 3;
    resetTransient(s);

    if (!trimmed || userPinnedModel(trimmed)) {
      s.phase = PHASE.IDLE;
      return s;
    }

    if (!looksLikeImplementationTask(trimmed)) {
      // Question: the planner answers it directly. Nothing to orchestrate without a planner model.
      if (!hasRole(cfg, "planner")) {
        s.phase = PHASE.IDLE;
        return s;
      }
      s.phase = PHASE.REVIEW;
      s.plan = "";
      s.question = true;
      s.reviews = 0;
      selectRole(agent, "planner");
      return s;
    }

    s.phase = PHASE.PLANNING;
    s.plan = "";
    s.question = false;
    s.handoffs = 0;
    s.reviews = 0;
    s.lastReason = "";
    selectRole(agent, "planner");
    record("plan", { turn });
    log("info", `turn ${turn}: planning`);
    return s;
  }

  /** A user message arrived mid-work: the planner reviews progress (and answers). */
  function requestReview(agent, text) {
    const s = stateFor(agent?.id);
    if (!s || s.phase === PHASE.IDLE) return false;
    if (s.phase === PHASE.HANDOFF) return false; // planner is already repairing
    rememberAgent(agent);
    const note = (text || "").trim();
    s.reviewNote = note.slice(0, MAX_NOTE_CHARS);
    s.phase = PHASE.REVIEW;
    s.question = !s.plan;
    s.reviews += 1;
    resetTransient(s);
    s.reviewNote = note.slice(0, MAX_NOTE_CHARS);
    selectRole(agent, "planner");
    log("info", `review requested: ${note.slice(0, 80)}`);
    return true;
  }

  /** Planner handed off: capture the plan and start execution. */
  function handToExecutor(agent, s, text) {
    const plan = extractPlan(text);
    if (plan) s.plan = plan;
    s.phase = PHASE.EXECUTING;
    s.question = false;
    resetTransient(s);
    s.planCompleteAt = Date.now();
    s.planSteps = countPlanSteps(s.plan);
    selectRole(agent, "executor");
    record("execute", { turn: s.turn, steps: s.planSteps });
    log("info", `hand-off to executor (plan ${s.plan.length} chars, ${s.planSteps} steps)`);
  }

  /** Count numbered steps in a markdown-ish plan; 0 when the plan has none. */
  function countPlanSteps(plan) {
    if (!plan) return 0;
    const matches = plan.match(/^\s*\d+[.)]\s+\S/gm);
    return matches ? matches.length : 0;
  }

  /** Execution friction: return control to the planner to repair the plan. */
  function handBack(agent, s, reason) {
    if (!s) return false;
    if (s.handoffs >= s.maxHandoffs) {
      log("warn", `hand-off budget exhausted (${s.handoffs}/${s.maxHandoffs}); staying on the executor`);
      resetTransient(s);
      return false;
    }
    s.handoffs += 1;
    s.phase = PHASE.HANDOFF;
    s.lastReason = String(reason || "unspecified friction").slice(0, 200);
    resetTransient(s);
    selectRole(agent, "planner");
    record("handback", { turn: s.turn, reason: s.lastReason });
    log("info", `hand-back to planner: ${s.lastReason}`);
    return true;
  }

  /** Count verification/edit failures from settled tool results. */
  function observeToolResult(agent, exec, result) {
    const s = stateFor(agent?.id);
    if (!s || s.phase !== PHASE.EXECUTING) return;
    if (s.reviewDue) return;
    if (!isFrictionTool(exec)) return;
    if (!isToolFailure(result)) {
      s.failureStreak = 0;
      s.failureSig = "";
      return;
    }
    const sig = `${exec.name}:${JSON.stringify(exec.args || {}).slice(0, 160)}`;
    s.failureStreak = s.failureSig === sig ? s.failureStreak + 1 : 1;
    s.failureSig = sig;
    const exit = extractExitCode(result);
    log("info", `friction failure #${s.failureStreak} (${exec.name}${exit != null ? `, exit ${exit}` : ""})`);
    if (s.failureStreak >= 2) {
      handBack(agent, s, `${exec.name} failed twice${exit != null ? ` (exit ${exit})` : ""}`);
    }
  }

  /** Read assistant text for the plan marker or an explicit hand-back. */
  function observeAssistant(agent, text) {
    const s = stateFor(agent?.id);
    if (!s || !text || s.phase === PHASE.IDLE) return;
    if (s.phase === PHASE.EXECUTING) {
      const reason = detectHandBack(text);
      if (reason) handBack(agent, s, reason);
      return;
    }
    if (detectPlanComplete(text)) handToExecutor(agent, s, text);
  }

  /** Called by the assemble hook: returns the section text for this step. */
  function sectionFor(agent) {
    const s = stateFor(agent?.id);
    if (!s || s.phase === PHASE.IDLE) return null;
    s.stepInPhase += 1;
    if (s.phase === PHASE.PLANNING) return plannerPrompt();
    if (s.phase === PHASE.HANDOFF) return plannerPrompt({ replanning: s.lastReason || "execution friction", plan: s.plan });
    if (s.phase === PHASE.REVIEW) {
      if (s.question && !s.plan) return questionPrompt();
      return plannerPrompt({
        reviewing: s.reviewNote ? `the user said: "${s.reviewNote.slice(0, 400)}"` : "periodic progress check.",
        plan: s.plan,
      });
    }
    if (s.phase === PHASE.EXECUTING) {
      const cfg = readConfig();
      const cadence = Number(cfg?.orchestrator?.reviewEverySteps) || 0;
      if (cadence > 0 && s.stepInPhase >= cadence) s.reviewDue = true;
      return executorPrompt(s.plan);
    }
    return null;
  }

  /**
   * Apply the phase to an assembled prompt: filter tools during planner phases and
   * append the orchestrator section. Returns the assembly unchanged when idle.
   */
  /**
   * Resolve the agent for a system-prompt/assemble call. AssembleContext carries no
   * `agent` field (verified against the DSH event contract), so the hook usually
   * passes undefined. Fall back to the only agent currently in a non-IDLE phase;
   * with more than one active agent we stay silent rather than cross-wire phases.
   */
  function agentForAssembly(agent) {
    if (agent?.id) return agent;
    let found = null;
    for (const [agentId, s] of states) {
      if (s.phase === PHASE.IDLE) continue;
      if (found) return null; // ambiguous: multiple agents mid-orchestration
      found = agents.get(agentId) || { id: agentId };
    }
    return found;
  }

  function decorateAssembly(agent, assembly) {
    agent = agentForAssembly(agent);
    const base = assembly && typeof assembly === "object" ? assembly : {};
    let text = null;
    try {
      text = sectionFor(agent);
    } catch (err) {
      log("warn", `section error: ${err?.message || err}`);
    }
    if (!text || !agent?.id) return assembly;
    const s = stateFor(agent?.id);
    const plannerPhase = s && (s.phase === PHASE.PLANNING || s.phase === PHASE.HANDOFF || s.phase === PHASE.REVIEW);
    let tools = base.tools;
    if (plannerPhase && Array.isArray(tools)) {
      const filtered = tools.filter((t) => PLANNER_TOOLS.has(t?.name));
      if (filtered.length > 0) tools = filtered;
    }
    const sections = Array.isArray(base.sections) ? base.sections : [];
    return {
      ...base,
      tools,
      sections: [...sections, { name: ORCHESTRATOR_SECTION, order: ORCHESTRATOR_ORDER, text }],
    };
  }

  /**
   * Defense in depth: deny mutating tools during planner phases.
   * Allowlist first, denylist second, and Jev classifies only the leftovers.
   * Always returns a Promise; call sites await it.
   */
  async function gateTool(agent, name) {
    const s = stateFor(agent?.id);
    if (!s) return null;
    const plannerPhase = s.phase === PHASE.PLANNING || s.phase === PHASE.HANDOFF || s.phase === PHASE.REVIEW;
    if (!plannerPhase) return null;
    if (PLANNER_TOOLS.has(name)) return null;
    const deny = () => ({
      kind: "cancel",
      reason: `[tokenslash orchestrator] "${name}" is disabled during the ${s.phase} phase (read-only). Finish the plan with ${PLAN_END_MARKER} to start execution.`,
    });
    if (PLANNER_DENY.has(name)) return deny();

    // Unknown tool: fail closed unless the Jev fallback is enabled and proves it safe.
    if (readConfig()?.modules?.orchestratorJevFallback !== true) return deny();
    const cached = gateCache.get(name);
    if (cached === true) return null;
    if (cached === false) return deny();
    let risk = "";
    try {
      risk = await classifyPlannerTool(jevClientOrGetter, name, readConfig());
    } catch (err) {
      log("warn", `gateTool Jev fallback failed for "${name}": ${err?.message || err}`);
      risk = "";
    }
    const safe = risk === "safe";
    gateCache.set(name, safe);
    return safe ? null : deny();
  }

  /**
   * The executor step just settled. When a review is due, switch to the planner so the
   * NEXT step runs it (sectionFor cannot switch in time: assemble runs after selection).
   */
  function afterStep(agent) {
    const s = stateFor(agent?.id);
    if (!s || s.phase !== PHASE.EXECUTING || !s.reviewDue) return false;
    s.phase = PHASE.REVIEW;
    s.reviewNote = "";
    s.reviews += 1;
    resetTransient(s);
    selectRole(agent, "planner");
    record("review", { turn: s.turn });
    log("info", "periodic progress review");
    return true;
  }

  /** Turn is about to close; may steer to keep it alive. */
  async function onTurnStopping(agent, turn, signal) {
    const s = stateFor(agent?.id);
    if (!s || s.phase === PHASE.IDLE) return;
    if (signal?.aborted) return;
    const text = s.lastText || lastAssistantText(agent);
    const plannerPhase = s.phase === PHASE.PLANNING || s.phase === PHASE.HANDOFF || s.phase === PHASE.REVIEW;

    if (plannerPhase && detectPlanComplete(text)) {
      handToExecutor(agent, s, text);
      await steer(agent, "[tokenslash orchestrator] Plan accepted. Execute it now: edit the files, run the builds and tests, verify against the plan.");
      return;
    }

    if (s.phase === PHASE.EXECUTING) {
      const reason = detectHandBack(text);
      if (reason) {
        handBack(agent, s, reason);
        await steer(agent, `[tokenslash orchestrator] Hand-back accepted (${s.lastReason}). Repair the plan and re-emit it with the marker.`);
        return;
      }
      if (s.reviewDue) {
        afterStep(agent);
        await steer(agent, "[tokenslash orchestrator] Progress check before finishing: review the plan against what was actually done, then re-emit it with the marker if work remains.");
        return;
      }
      finish(agent, s, "complete");
      return;
    }

    if (s.phase === PHASE.REVIEW) {
      if (!s.plan) {
        finish(agent, s, "question-answered");
        return;
      }
      if (STOP_INTENT.test(s.reviewNote || "")) {
        finish(agent, s, "stopped-by-user");
        return;
      }
      // Planner answered without re-emitting the plan: resume execution with the plan as-is.
      handToExecutor(agent, s, "");
      await steer(agent, "[tokenslash orchestrator] Review answered. Continue executing the plan and verify your work.");
      return;
    }

    // Planner closed without the marker (planning or hand-off repair).
    if (s.nudges < MAX_NUDGES) {
      s.nudges += 1;
      await steer(agent, s.phase === PHASE.HANDOFF
        ? `[tokenslash orchestrator] You have not re-emitted the plan. Repair it for: ${s.lastReason}. Output the FULL plan ending with the marker ${PLAN_END_MARKER}.`
        : `[tokenslash orchestrator] You ended planning without the marker. Output the complete plan (goal, files, ordered steps, verification commands, re-planning triggers) ending with the marker ${PLAN_END_MARKER}. If you need a decision from the user, ask it now in one line and stop.`);
      return;
    }
    finish(agent, s, s.phase === PHASE.HANDOFF ? "handoff-unresolved" : "no-plan");
  }

  /** Record the latest assistant text for an agent (fed from session/event). */
  function noteAssistantText(agentId, text) {
    const s = stateFor(agentId);
    if (!s || s.phase === PHASE.IDLE) return;
    const agent = agents.get(agentId);
    const t = typeof text === "string" ? text : "";
    s.lastText = t;
    s.nudges = 0;
    if (s.phase === PHASE.EXECUTING) {
      const reason = detectHandBack(t);
      if (reason && agent) handBack(agent, s, reason);
      return;
    }
    if (detectPlanComplete(t) && agent) handToExecutor(agent, s, t);
  }

  function lastAssistantText(agent) {
    const messages = agent?.session?.messages;
    if (Array.isArray(messages)) {
      for (let i = messages.length - 1; i >= 0; i--) {
        const msg = messages[i];
        if (msg?.role === "assistant") {
          const t = messageText(msg);
          if (t) return t;
        }
      }
    }
    return "";
  }

  async function steer(agent, content) {
    try {
      if (typeof agent?.steer === "function") await agent.steer({ role: "user", content, source: { kind: ORCHESTRATOR_SOURCE_KIND } });
    } catch (err) {
      log("warn", `steer failed: ${err?.message || err}`);
    }
  }

  function finish(agent, s, reason) {
    restoreBaseline(agent, s);
    s.phase = PHASE.IDLE;
    s.plan = "";
    s.question = false;
    s.reviewDue = false;
    s.reviewNote = "";
    record("finished", {
      turn: s.turn,
      reason,
      steps: s.planSteps || 0,
      planCompleteAt: s.planCompleteAt || 0,
      sessionId: agent?.id,
    });
    log("info", `turn ${s.turn} finished (${reason})`);
  }

  function snapshot(agentId) {
    const s = stateFor(agentId);
    if (!s) return { phase: PHASE.IDLE };
    return {
      phase: s.phase,
      turn: s.turn,
      stepInPhase: s.stepInPhase,
      handoffs: s.handoffs,
      maxHandoffs: s.maxHandoffs,
      reviews: s.reviews,
      failureStreak: s.failureStreak,
      planChars: s.plan.length,
      planSteps: s.planSteps || 0,
      planCompleteAt: s.planCompleteAt || 0,
      planPreview: s.plan ? s.plan.slice(0, 240).trim() : "",
      lastReason: s.lastReason,
    };
  }

  function listStates() {
    return [...states.entries()].map(([agentId, s]) => ({ agentId, ...snapshot(agentId) }));
  }

  return {
    PHASE,
    states,
    isEnabled,
    hasRole,
    stateFor,
    drop,
    beginTurn,
    requestReview,
    handBack,
    observeToolResult,
    observeAssistant,
    sectionFor,
    decorateAssembly,
    gateTool,
    afterStep,
    onTurnStopping,
    snapshot,
    listStates,
    restoreBaseline,
    noteAssistantText,
  };
}

/**
 * Wire the orchestrator to DSH events. Model selection and phase gating are handled
 * here; the assemble/pre-execute waterfalls are decorated by the plugin entry point.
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
  const enabled = () => orchestrator.isEnabled(readConfig());

  // Turn start. inbox/claimed fires inside preStep before model.current(), so the
  // role selected here applies to this very step.
  //
  // Two rules keep the phase machine from locking a session into read-only mode:
  //   1. Our own steer() continuations ("Plan accepted. Execute it now…") are not user
  //      turns. Treating them as one flipped EXECUTING back to REVIEW right after the
  //      hand-off, so the executor never ran and every mutating tool stayed denied.
  //   2. A genuine new user turn always re-classifies via beginTurn. A previous turn
  //      that ended while still in a planner phase (interrupted, errored, question
  //      asked) must not route every later message into requestReview.
  const isOwnMessage = (message) => message?.source?.kind === ORCHESTRATOR_SOURCE_KIND;
  on("agent/inbox/claimed", (payload = {}, next) => {
    try {
      const { agent, message, turn } = payload;
      if (enabled() && agent?.id && !isOwnMessage(message)) {
        const s = orchestrator.stateFor(agent.id);
        if (!s || s.phase === PHASE.IDLE || s.turn !== turn) {
          orchestrator.beginTurn(agent, messageText(message), turn);
        }
      }
    } catch (err) {
      ctx?.logger?.warn?.(`[tokenslash] orchestrator: inbox/claimed error: ${err?.message || err}`);
    }
    return typeof next === "function" ? next() : undefined;
  });

  // Mid-work user message: planner reviews progress and answers.
  on("agent/inbox/inserted", (payload = {}, next) => {
    try {
      const { agent, message } = payload;
      if (enabled() && agent?.id && !isOwnMessage(message)) {
        orchestrator.requestReview(agent, messageText(message));
      }
    } catch (err) {
      ctx?.logger?.warn?.(`[tokenslash] orchestrator: inbox/inserted error: ${err?.message || err}`);
    }
    return typeof next === "function" ? next() : undefined;
  });

  // Tool results: count friction and switch to the planner for a due review.
  on("tools/post-execute", (exec, result, next) => {
    try {
      if (enabled() && exec?.agent?.id) {
        orchestrator.observeToolResult(exec.agent, exec, result);
        orchestrator.afterStep(exec.agent);
      }
    } catch (err) {
      ctx?.logger?.warn?.(`[tokenslash] orchestrator: post-execute error: ${err?.message || err}`);
    }
    return typeof next === "function" ? next() : { kind: "accept" };
  });

  // Assistant text: plan marker and explicit hand-back marker. session/event carries
  // (session, event); the session id is the agent id.
  on("session/event", (session, event) => {
    try {
      if (!enabled() || event?.type !== "assistant/message") return;
      const agentId = session?.id ?? session?.sessionId;
      if (!agentId) return;
      orchestrator.noteAssistantText(agentId, messageText(event?.data?.message));
    } catch {
      // never interfere with session dispatch
    }
  });

  // Turn is closing: continue with the executor when a plan is ready.
  on("agent/turn-stopping", (payload = {}) => {
    try {
      if (!enabled() || !payload?.agent?.id) return undefined;
      return orchestrator.onTurnStopping(payload.agent, payload.turn, payload.signal);
    } catch (err) {
      ctx?.logger?.warn?.(`[tokenslash] orchestrator: turn-stopping error: ${err?.message || err}`);
      return undefined;
    }
  });

  // Disposal cleanup.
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
