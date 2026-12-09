// Step router for the tokenslash orchestrator.
//
// Per-step routing, not phases. Every generation step runs either on the "brain"
// (the user's own model, which owns the conversation and every judgment call) or on
// the "worker" (a cheaper configured model for cheap repetitive work). Nothing is
// ever denied or aborted; a step that lands on the worker runs to completion and the
// NEXT step re-classifies. This module is the classifier: a pure function, ~zero
// cost, Jev only as an opt-in fallback for leftovers, defaulting to the brain on any
// uncertainty.

/** @typedef {"brain"|"worker"|"unsure"} RouteKind */

/** Reason codes returned for telemetry/debug. */
export const ROUTE_REASON = Object.freeze({
  DISABLED: "disabled",
  NO_WORKER: "no-worker-model",
  USER_PIN: "user-pinned-model",
  OWN_MESSAGE: "own-message",
  STOP_INTENT: "stop-intent",
  STEP_DECISION: "decision-keywords",
  STEP_RISK: "risk-keywords",
  STEP_TOOL_FOLLOW: "tool-followthrough",
  STEP_WORK_STREAK: "worker-streak-cap",
  STEP_CONTINUATION: "continuation",
  STEP_FRICTION: "friction",
  STICKY: "sticky",
  DEFAULT_BRAIN: "default-brain",
  JEV_WORKER: "jev-worker",
  JEV_BRAIN: "jev-brain",
});

/** Text that always keeps a step on the brain (judgment, ambiguity, design). */
const BRAIN_INTENT =
  /\b(should|which|recommend|design|architect|plan|decide|choose|why|explain|review|trade ?off|pros? and cons?|best (way|approach)|approach|clarify|unclear|ambigu|requirement|intent|goal)\b/i;

/** Text that strongly suggests cheap repetitive work. */
const WORKER_INTENT =
  /\b(run|execute|apply|format|rename|reformat|prettify|lint|fix (the )?(typo|lint|format)|boilerplate|scaffold|generate (a )?(stub|skeleton)|copy|paste|batch|bulk|list all|find all|read (the )?file|show me the|grep for|search for|replace all|update (the )?import)\b/i;

/** A message that is just "continue / go on / proceed" after a tool result. */
const CONTINUATION = /^\s*(continue|go on|keep going|proceed|carry on|next|ok(ay)?|yes|yep|sure|do it|go ahead|finish)\b[\s.!?]*$/i;

/** The user explicitly stopping the turn: route to the brain to honor it cleanly. */
const STOP_INTENT = /\b(stop|halt|pause|cancel|never ?mind|don'?t continue|do not continue|leave it|abort)\b/i;

/** An explicit inline model pin (e.g. "@gpt-4o ...") keeps the brain in control. */
const MODEL_PIN = /(^|\s)@([a-z0-9][\w.-]*)\b/i;

export function userPinnedModel(text) {
  return MODEL_PIN.test(String(text || ""));
}

/**
 * Decide the route for the NEXT step.
 *
 * Inputs are plain values so the function is trivially unit-testable:
 *
 *   classifyStep({
 *     enabled,            // orchestrator module on?
 *     workerConfigured,   // executor model set in config?
 *     userText,           // the user message that opened the turn ("" for continuations)
 *     isOwnMessage,       // this step is our own steer continuation
 *     lastObsKind,        // "tool-result" | "assistant-text" | "user-text" | "none"
 *     workerStreak,       // consecutive worker steps so far this turn
 *     workerStepCap,      // max worker steps before forcing the brain (0 = unlimited)
 *     failureStreak,      // consecutive friction tool failures
 *     sticky,             // bias toward the current model on ambiguous steps
 *     currentRoute,       // "brain" | "worker" | null (what the last step used)
 *   })
 *
 * @returns {{ route: RouteKind, reason: string }}
 */
export function classifyStep({
  enabled = false,
  workerConfigured = false,
  userText = "",
  isOwnMessage = false,
  lastObsKind = "none",
  workerStreak = 0,
  workerStepCap = 0,
  failureStreak = 0,
  sticky = true,
  currentRoute = null,
} = {}) {
  if (!enabled) return { route: "brain", reason: ROUTE_REASON.DISABLED };
  if (!workerConfigured) return { route: "brain", reason: ROUTE_REASON.NO_WORKER };

  const text = String(userText || "").trim();

  // Hard brain rules. The user's own voice and any stopping/judgment signal always
  // stays on the brain regardless of streaks or stickiness.
  if (userPinnedModel(text)) return { route: "brain", reason: ROUTE_REASON.USER_PIN };
  if (STOP_INTENT.test(text)) return { route: "brain", reason: ROUTE_REASON.STOP_INTENT };
  if (BRAIN_INTENT.test(text)) return { route: "brain", reason: ROUTE_REASON.STEP_DECISION };

  // Fresh user text that looks like rote work goes to the worker.
  if (WORKER_INTENT.test(text)) return { route: "worker", reason: ROUTE_REASON.STEP_DECISION };

  // Continuations (our own steer, a bare "continue", or a tool-result follow-through
  // with no fresh directive) stay on the worker; friction or the streak cap bounce
  // them back to the brain.
  const isContinuation =
    isOwnMessage || CONTINUATION.test(text) || (lastObsKind === "tool-result" && !text);
  if (isContinuation) {
    if (failureStreak >= 2) return { route: "brain", reason: ROUTE_REASON.STEP_FRICTION };
    if (workerStepCap > 0 && workerStreak >= workerStepCap) {
      return { route: "brain", reason: ROUTE_REASON.STEP_WORK_STREAK };
    }
    return { route: "worker", reason: lastObsKind === "tool-result" ? ROUTE_REASON.STEP_TOOL_FOLLOW : ROUTE_REASON.STEP_CONTINUATION };
  }

  // Stickiness: keep the live model on steps with no directive either way, to avoid
  // burning context on a swap for nothing.
  if (sticky && currentRoute) return { route: currentRoute, reason: ROUTE_REASON.STICKY };

  // The heuristics could not place this text. Let the caller try Jev; the default
  // when Jev is off or uncertain is the brain (uncertainty is brain-shaped).
  return { route: "unsure", reason: ROUTE_REASON.DEFAULT_BRAIN };
}

/**
 * Optional Jev fallback for text the heuristics could not place. Returns "worker"
 * only when Jev confidently classifies the step as cheap/repetitive; anything else
 * (including Jev being unavailable) resolves to the brain. Never throws.
 *
 * @param {object|null} jevClient - a JevClient-like with classifyStep or triage
 * @param {string} userText
 * @returns {Promise<RouteKind>}
 */
export async function classifyStepWithJev(jevClient, userText) {
  try {
    const client = typeof jevClient === "function" ? jevClient() : jevClient;
    if (!client || typeof client.classifyStep !== "function") return "brain";
    const out = await client.classifyStep({ text: String(userText || "").slice(0, 2000) });
    return out === "worker" ? "worker" : "brain";
  } catch {
    return "brain";
  }
}

export default { classifyStep, classifyStepWithJev, userPinnedModel, ROUTE_REASON };
