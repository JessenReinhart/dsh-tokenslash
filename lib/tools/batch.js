// lib/tools/batch.js
// Batch tool execution for dsh-tokenslash, inspired by Maki.
// Executes multiple independent tool calls in a single turn, eliminating
// multi-turn context re-send round trips.

export const MAX_BATCH_CALLS = 15;

/**
 * Strip provider/harness namespaces the model may copy verbatim from the
 * native tool-call payload (e.g. "functions.pwsh", "default_api:pwsh").
 * DSH registers tools under bare names, so lookup must match those.
 */
export function normalizeToolName(name) {
  if (typeof name !== "string") return "";
  return name.trim().replace(/^(?:functions\.|tools\.|default_api:|functions:)/i, "");
}

/**
 * Normalize one batch entry to { tool, args }. Accepts the shapes models
 * actually emit: { tool, args }, { name, arguments }, { function: { name, arguments } },
 * and even a bare tool-name string. Stringified args are JSON-parsed.
 */
export function normalizeBatchCall(call) {
  if (typeof call === "string") return { tool: normalizeToolName(call), args: {} };
  const fn = call?.function;
  let rawName = call?.tool ?? call?.name ?? fn?.name ?? "";
  let args = call?.args ?? call?.arguments ?? call?.input ?? fn?.arguments ?? {};
  if (typeof args === "string") {
    try { args = JSON.parse(args); } catch { args = {}; }
  }
  if (args === null || typeof args !== "object" || Array.isArray(args)) args = {};
  return { tool: normalizeToolName(rawName), args };
}

/**
 * Execute a single normalized batch call.
 * Kept separate so series and parallel modes share identical failure isolation.
 */
async function executeOneCall(normalized, ctx, scope, toolCtx, options = {}) {
  const startTime = Date.now();
  const { tool: toolName, args } = normalized;

  if (!toolName) {
    return {
      index: normalized.index,
      tool: "",
      success: false,
      error: "Missing tool name in batch call entry",
      durationMs: 0,
    };
  }

  // 1. Guard against recursive batches
  if (toolName === "tokenslash_batch") {
    return {
      index: normalized.index,
      tool: toolName,
      success: false,
      error: "Recursive tokenslash_batch calls are disallowed",
      durationMs: Date.now() - startTime,
    };
  }

  // 1b. Host gate (e.g. orchestrator planner phase) applies to batch members too;
  // calling tool.execute directly would bypass tools/pre-execute entirely.
  if (typeof options.guard === "function") {
    let deny = null;
    try {
      deny = await options.guard(toolName);
    } catch (err) {
      deny = { kind: "cancel", reason: `[tokenslash_batch] guard error for "${toolName}": ${err?.message || err}` };
    }
    if (deny) {
      return {
        index: normalized.index,
        tool: toolName,
        success: false,
        error: deny.reason || `Tool '${toolName}' rejected by batch guard`,
        durationMs: Date.now() - startTime,
      };
    }
  }

  // 2. Resolve tool from context with scope fallback
  let tool;
  if (typeof ctx?.tools?.get === "function") {
    if (scope) {
      tool = ctx.tools.get(toolName, scope);
    }
    if (!tool) {
      tool = ctx.tools.get(toolName);
    }
  }
  if (!tool && typeof ctx?.tools?.resolveExecution === "function") {
    tool = ctx.tools.resolveExecution(toolName, scope, true);
  }

  if (!tool || typeof tool.execute !== "function") {
    return {
      index: normalized.index,
      tool: toolName,
      success: false,
      error: `Tool '${toolName}' not found or not executable`,
      durationMs: Date.now() - startTime,
    };
  }

  // 3. Execute tool with isolated error handling
  try {
    const callExec = toolCtx ? { ...toolCtx, name: toolName, arguments: args } : undefined;
    const res = await tool.execute(args, callExec);
    return {
      index: normalized.index,
      tool: toolName,
      success: true,
      result: res,
      durationMs: Date.now() - startTime,
    };
  } catch (err) {
    return {
      index: normalized.index,
      tool: toolName,
      success: false,
      error: err?.message || String(err),
      durationMs: Date.now() - startTime,
    };
  }
}

/**
 * Execute a batch of tool calls against the scoped tool registry.
 * `options.mode` selects "parallel" (default) or "series" (sequential).
 */
export async function executeBatch(calls, ctx, toolCtx, options = {}) {
  if (!Array.isArray(calls)) {
    throw new Error("calls must be an array of tool invocations");
  }

  if (calls.length === 0) {
    return { count: 0, results: [] };
  }

  if (calls.length > MAX_BATCH_CALLS) {
    throw new Error(`Exceeded maximum batch calls limit of ${MAX_BATCH_CALLS} (received ${calls.length})`);
  }

  const mode = options?.mode ?? "parallel";
  const scope = toolCtx?.agent ?? toolCtx?.scope;
  const normalized = calls.map((rawCall, index) => ({
    ...normalizeBatchCall(rawCall),
    index,
  }));

  const results = [];

  if (mode === "series") {
    for (const call of normalized) {
      try {
        results.push(await executeOneCall(call, ctx, scope, toolCtx, options));
      } catch (err) {
        results.push({
          index: call.index,
          tool: call.tool || "unknown",
          success: false,
          error: err?.message || "Execution rejected",
          durationMs: 0,
        });
      }
    }
  } else {
    const promises = normalized.map((call) => executeOneCall(call, ctx, scope, toolCtx, options));
    const settled = await Promise.allSettled(promises);
    for (const s of settled) {
      if (s.status === "fulfilled") {
        results.push(s.value);
      } else {
        results.push({
          index: results.length,
          tool: "unknown",
          success: false,
          error: s.reason?.message || "Execution rejected",
          durationMs: 0,
        });
      }
    }
  }

  // Sort by original invocation index
  results.sort((a, b) => a.index - b.index);

  return {
    count: results.length,
    successful: results.filter((r) => r.success).length,
    failed: results.filter((r) => !r.success).length,
    results,
  };
}

export default { executeBatch, MAX_BATCH_CALLS };
