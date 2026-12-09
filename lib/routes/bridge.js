// Bridge routes for TokenSlash - Host <-> Web Settings UI communication
import { BRIDGE_PREFIX, MAX_JSON_BODY_BYTES } from "../shared/constants.js";
import { getConfigForProvider, ConfigSchema, unwrapConfig, stripUnknownConfigKeys } from "../config.js";
import { JevClient } from "../jev-client.js";
import { listProviders } from "../providers.js";
import {
  PERSISTENCE_UNAVAILABLE,
  getService,
  persistSettings,
} from "../shared/capabilities.js";

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.setHeader("x-content-type-options", "nosniff");
  res.end(body);
}

function sendError(res, status, message, details = null) {
  const payload = { error: message };
  if (details) payload.details = details;
  sendJson(res, status, payload);
}

async function readJsonBody(req, maxBytes = MAX_JSON_BODY_BYTES) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > maxBytes) {
      throw new Error(`Request body exceeds limit of ${maxBytes} bytes`);
    }
    chunks.push(buffer);
  }
  if (chunks.length === 0) return {};
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text.trim()) return {};
  return JSON.parse(text);
}

export function registerBridgeRoutes(ctx, config, telemetry, getClientOrInstance, setClientFn, getOrchestrator = null) {
  const currentConfig = config;
  const getJevClient = typeof getClientOrInstance === "function" ? getClientOrInstance : () => getClientOrInstance;
  const setJevClient = typeof setClientFn === "function" ? setClientFn : () => {};
  const resolveOrchestrator = typeof getOrchestrator === "function" ? getOrchestrator : () => getOrchestrator;

  let cachedModels = [];
  let lastModelsFetch = 0;
  const MODELS_CACHE_TTL = 30000;

  async function getOrFetchModels() {
    const now = Date.now();
    if (cachedModels.length > 0 && now - lastModelsFetch < MODELS_CACHE_TTL) {
      return cachedModels;
    }
    const models = await getJevClient().getModels().catch(() => []);
    if (models.length > 0) {
      cachedModels = models;
      lastModelsFetch = now;
    }
    return cachedModels.length > 0 ? cachedModels : models;
  }

  const routes = [
    ctx.webServer.register({
      kind: "exact",
      path: `${BRIDGE_PREFIX}/config`,
      handler: async (req, res) => {
        if (req.method !== "GET") return sendError(res, 405, "Method not allowed");
        try {
          // Skipping model fetch for immediate config response\n
          sendJson(res, 200, { config: currentConfig, providers: listProviders() });
        } catch (err) {
          ctx.logger?.error?.(`[tokenslash] get config error: ${err.message}`);
          sendError(res, 500, err.message);
        }
      },
    }),

    ctx.webServer.register({
      kind: "exact",
      path: `${BRIDGE_PREFIX}/providers`,
      handler: async (req, res) => {
        if (req.method !== "GET") return sendError(res, 405, "Method not allowed");
        try {
          sendJson(res, 200, { providers: listProviders() });
        } catch (err) {
          sendError(res, 500, err.message);
        }
      },
    }),

    ctx.webServer.register({
      kind: "exact",
      path: `${BRIDGE_PREFIX}/harness-models`,
      handler: async (req, res) => {
        if (req.method !== "GET") return sendError(res, 405, "Method not allowed");
        try {
          const llm = ctx.get ? ctx.get("llm") : ctx.llm;
          if (!llm || typeof llm.listProviders !== "function") {
            return sendJson(res, 200, { models: [] });
          }
          const providers = llm.listProviders() || [];
          const allModels = [];
          for (const p of providers) {
            try {
              const mList = await llm.listModels(p.id);
              if (Array.isArray(mList)) {
                for (const m of mList) {
                  allModels.push({
                    id: m.id,
                    provider: p.id,
                    name: m.name || m.id,
                    displayName: `${p.name || p.id} / ${m.name || m.id}`,
                  });
                }
              }
            } catch {
              // ignore single provider failures
            }
          }
          sendJson(res, 200, { models: allModels });
        } catch (err) {
          ctx.logger?.error?.(`[tokenslash] harness-models error: ${err.message}`);
          sendJson(res, 200, { models: [] });
        }
      },
    }),

    ctx.webServer.register({
      kind: "exact",
      path: `${BRIDGE_PREFIX}/describe`,
      handler: async (req, res) => {
        if (req.method !== "POST") return sendError(res, 405, "Method not allowed");
        try {
          const body = await readJsonBody(req);
          const { task, context, model } = body;
          if (!task) return sendError(res, 400, "Missing task");
          const prompt = `Analyze this task and determine optimal subagent tier (cheap/medium/smart) and recommended model. Task: ${task}${context ? ` Context: ${context}` : ""}`;
          const questions = {
            tier: {
              type: "choice",
              criteria: {
                cheap: "Simple, well-defined, low context",
                medium: "Moderate complexity, some reasoning",
                smart: "High complexity, deep reasoning, large context",
              },
              instructions: prompt,
            },
          };
          const result = await getJevClient().triage(questions, { model: model || currentConfig.model });
          sendJson(res, 200, {
            tier: result.tier?.choice || "medium",
            model: model || currentConfig.model,
            confidence: result.tier?.score || 0.5,
            reasoning: result.tier?.reasoning || "",
          });
        } catch (err) {
          ctx.logger?.error?.(`[tokenslash] describe error: ${err.message}`);
          sendError(res, err.message.includes("limit") ? 400 : 500, err.message);
        }
      },
    }),

    ctx.webServer.register({
      kind: "exact",
      path: `${BRIDGE_PREFIX}/save`,
      handler: async (req, res) => {
        if (req.method !== "POST") return sendError(res, 405, "Method not allowed");
        let validated;
        try {
          const body = await readJsonBody(req);
          if (typeof body.pinnedTools === "string") {
            body.pinnedTools = body.pinnedTools.split(",").map((s) => s.trim()).filter(Boolean);
          }
          // Schemastery volatile fields are proxy wrappers for RC form editing.
          // Persistence, API responses, and clients must receive ordinary JSON.
          // Strip keys the live schema no longer declares first: stale user-layer
          // keys (renamed fields from older versions) would otherwise reach the
          // host settings write, which rejects the whole save with
          // `Config field "x" is not volatile`.
          validated = stripUnknownConfigKeys(body);
          validated = unwrapConfig(ConfigSchema(validated));
        } catch (err) {
          ctx.logger?.error?.(`[tokenslash] save validation error: ${err.message}`);
          return sendError(res, 400, err.message, { persisted: false });
        }
        // Persist FIRST: the in-memory config and the shared JevClient are only
        // touched after the host settings service accepted the write. An
        // unavailable or failing persistence path rejects the request — a save
        // that did not reach disk is never reported as success.
        // persistSettings uses the verified replace -> update -> set ladder on
        // both hosts and never settings.write / settings.configure.
        try {
          await persistSettings(getService(ctx, "settings"), "tokenslash", validated);
        } catch (err) {
          const status = err?.code === PERSISTENCE_UNAVAILABLE ? 503 : 500;
          ctx.logger?.error?.(`[tokenslash] save rejected, config NOT persisted: ${err.message}`);
          return sendError(res, status, err.message, { persisted: false });
        }
        try {
          Object.assign(currentConfig, validated);
          const newClientConfig = getConfigForProvider(validated.provider || currentConfig.provider, validated);
          const newClient = new JevClient(newClientConfig);
          setJevClient(newClient);
          sendJson(res, 200, { ok: true, persisted: true, config: currentConfig });
        } catch (err) {
          // Persistence already succeeded; an in-memory propagation failure must
          // not masquerade as a persistence failure.
          ctx.logger?.error?.(`[tokenslash] save applied but client refresh failed: ${err.message}`);
          sendError(res, 500, err.message, { persisted: true });
        }
      },
    }),

    ctx.webServer.register({
      kind: "exact",
      path: `${BRIDGE_PREFIX}/test`,
      handler: async (req, res) => {
        if (req.method !== "POST") return sendError(res, 405, "Method not allowed");
        try {
          const body = await readJsonBody(req);
          const { provider, customBaseUrl, apiKey, model, timeoutMs } = body;
          // When the request specifies a different provider, do not inherit the
          // current config's customBaseUrl — let getConfigForProvider resolve it
          // from JEV_PROVIDERS so the correct endpoint is used (e.g. /v1/decisions).
          const sameProvider = !provider || provider === currentConfig.provider;
          const testConfig = getConfigForProvider(provider || currentConfig.provider, {
            customBaseUrl: customBaseUrl || (sameProvider ? currentConfig.customBaseUrl : undefined),
            apiKey: apiKey || currentConfig.apiKey,
            model: model || (sameProvider ? currentConfig.model : undefined),
          });
          const testClient = new JevClient(testConfig, { timeoutMs: timeoutMs || 8000 });
          const result = await testClient.testConnection({ timeoutMs: timeoutMs || 8000 });
          sendJson(res, 200, result);
        } catch (err) {
          ctx.logger?.error?.(`[tokenslash] test error: ${err.message}`);
          sendJson(res, 200, { ok: false, error: err.message });
        }
      },
    }),

    ctx.webServer.register({
      kind: "exact",
      path: `${BRIDGE_PREFIX}/triage`,
      handler: async (req, res) => {
        if (req.method !== "POST") return sendError(res, 405, "Method not allowed");
        try {
          const body = await readJsonBody(req);
          const { questions, model, timeoutMs, retries } = body;
          const result = await getJevClient().triage(questions || {}, {
            model: model || currentConfig.model,
            timeoutMs,
            retries,
          });
          sendJson(res, 200, result);
        } catch (err) {
          ctx.logger?.error?.(`[tokenslash] triage error: ${err.message}`);
          sendError(res, 500, err.message);
        }
      },
    }),

    ctx.webServer.register({
      kind: "exact",
      path: `${BRIDGE_PREFIX}/models`,
      handler: async (req, res) => {
        if (req.method !== "GET") return sendError(res, 405, "Method not allowed");
        try {
          const models = await getOrFetchModels();
          sendJson(res, 200, { models, current: currentConfig.model, provider: currentConfig.provider });
        } catch (err) {
          ctx.logger?.error?.(`[tokenslash] models error: ${err.message}`);
          sendError(res, 500, err.message);
        }
      },
    }),

    ctx.webServer.register({
      kind: "exact",
      path: `${BRIDGE_PREFIX}/subagent-model`,
      handler: async (req, res) => {
        if (req.method !== "GET") return sendError(res, 405, "Method not allowed");
        try {
          sendJson(res, 200, telemetry.getLastModelPick());
        } catch (err) {
          ctx.logger?.error?.(`[tokenslash] subagent-model error: ${err.message}`);
          sendError(res, 500, err.message);
        }
      },
    }),

    ctx.webServer.register({
      kind: "exact",
      path: `${BRIDGE_PREFIX}/stats`,
      handler: async (req, res) => {
        if (req.method !== "GET") return sendError(res, 405, "Method not allowed");
        try {
          const url = new URL(req.url || "/", "http://dsh.internal");
          const session = url.searchParams.get("session") || url.searchParams.get("sessionId") || null;
          sendJson(res, 200, telemetry.getStats(session));
        } catch (err) {
          ctx.logger?.error?.(`[tokenslash] stats error: ${err.message}`);
          sendError(res, 500, err.message);
        }
      },
    }),

    ctx.webServer.register({
      kind: "exact",
      path: `${BRIDGE_PREFIX}/history`,
      handler: async (req, res) => {
        if (req.method !== "GET") return sendError(res, 405, "Method not allowed");
        try {
          const url = new URL(req.url || "/", "http://dsh.internal");
          const limit = Math.min(parseInt(url.searchParams.get("limit") || "100", 10), 500);
          sendJson(res, 200, { history: telemetry.getHistory(limit) });
        } catch (err) {
          ctx.logger?.error?.(`[tokenslash] history error: ${err.message}`);
          sendError(res, 500, err.message);
        }
      },
    }),
    ctx.webServer.register({
      kind: "exact",
      path: `${BRIDGE_PREFIX}/orchestrator`,
      handler: async (req, res) => {
        try {
          const orchestrator = resolveOrchestrator();
          const url = new URL(req.url || "/", "http://dsh.internal");
          const session = url.searchParams.get("session") || url.searchParams.get("sessionId") || null;
          if (req.method === "POST") {
            const body = await readJsonBody(req);
            const sid = typeof body.sessionId === "string" && body.sessionId ? body.sessionId : session;
            if (!sid) return sendError(res, 400, "sessionId required");
            const value = body.enabled === true ? true : body.enabled === false ? false : null;
            if (typeof orchestrator?.setSessionEnabled === "function") {
              orchestrator.setSessionEnabled(sid, value);
            }
            const enabledNow = typeof orchestrator?.getSessionEnabled === "function"
              ? orchestrator.getSessionEnabled(sid)
              : null;
            return sendJson(res, 200, {
              sessionId: sid,
              sessionEnabled: enabledNow,
              enabled: Boolean(currentConfig.enabled && currentConfig.modules?.orchestrator === true),
            });
          }
          if (req.method !== "GET") return sendError(res, 405, "Method not allowed");
          const body = {
            enabled: Boolean(currentConfig.enabled && currentConfig.modules?.orchestrator === true),
            config: currentConfig.orchestrator || {},
            states: orchestrator?.listStates ? orchestrator.listStates() : [],
          };
          if (session && typeof orchestrator?.getSessionEnabled === "function") {
            body.sessionEnabled = orchestrator.getSessionEnabled(session);
          }
          if (session && typeof orchestrator?.snapshot === "function") {
            body.session = orchestrator.snapshot(session);
          }
          if (session && typeof telemetry?.getLastRouteSummary === "function") {
            body.routeSummary = telemetry.getLastRouteSummary(session);
          }
          sendJson(res, 200, body);
        } catch (err) {
          ctx.logger?.error?.(`[tokenslash] orchestrator error: ${err.message}`);
          sendError(res, 500, err.message);
        }
      },
    }),
  ];

  return { routes };
}

export default registerBridgeRoutes;

