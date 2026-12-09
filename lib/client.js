window.__ModuleLoader__.load({
  id: "dsh-tokenslash",
  factory: (require) => {
    const React = require("react");
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    // Styles
    const CSS_ID = "dsh-tokenslash-styles";
    if (typeof document !== "undefined" && !document.getElementById(CSS_ID)) {
      const style = document.createElement("style");
      style.id = CSS_ID;
      style.textContent = `
        .ts-container { padding: 16px; font-family: var(--dsh-font-family, system-ui, sans-serif); color: var(--dsw-alias-label-primary, #e6edf3); }
        .ts-header { margin-bottom: 20px; }
        .ts-title { font-size: 18px; font-weight: 600; margin: 0 0 6px 0; display: flex; align-items: center; gap: 8px; }
        .ts-desc { font-size: 13px; color: var(--dsw-alias-label-secondary, #8b949e); margin: 0; }
        .ts-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 20px; }
        .ts-stat-card { background: var(--dsw-alias-bg-subtle, rgba(255,255,255,0.04)); border: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,0.1)); border-radius: 8px; padding: 12px 16px; }
        .ts-stat-value { font-size: 22px; font-weight: 700; color: var(--dsw-alias-state-business-primary, #58a6ff); font-family: var(--ds-font-family-code, monospace); }
        .ts-stat-label { font-size: 12px; color: var(--dsw-alias-label-tertiary, #8b949e); margin-top: 4px; }
        .ts-section { background: var(--dsw-alias-bg-subtle, rgba(255,255,255,0.02)); border: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,0.08)); border-radius: 8px; padding: 16px; margin-bottom: 16px; }
        .ts-section-title { font-size: 14px; font-weight: 600; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; }
        .ts-row { display: flex; gap: 12px; align-items: center; margin-bottom: 12px; }
        .ts-label { font-size: 13px; min-width: 140px; color: var(--dsw-alias-label-secondary, #c9d1d9); }
        .ts-input, .ts-select { flex: 1; background: var(--dsw-alias-bg-base, rgba(0,0,0,0.2)); border: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,0.15)); border-radius: 6px; padding: 6px 10px; color: inherit; font-size: 13px; outline: none; }
        .ts-input:focus, .ts-select:focus { border-color: var(--dsw-alias-state-business-primary, #58a6ff); }
        .ts-button { background: var(--dsw-alias-bg-subtle, rgba(255,255,255,0.08)); border: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,0.15)); border-radius: 6px; padding: 6px 14px; color: inherit; font-size: 13px; cursor: pointer; }
        .ts-button:hover { background: rgba(255,255,255,0.12); }
        .ts-button-primary { background: var(--dsw-alias-state-business-primary, #238636); border-color: transparent; color: #fff; }
        .ts-button-primary:hover { background: #2ea043; }
        .ts-button-disabled { opacity: 0.5; cursor: not-allowed; }
        .ts-badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: 600; background: rgba(88,166,255,0.15); color: #58a6ff; }
        .ts-preset-group { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 14px; }
        .ts-preset-btn { background: var(--dsw-alias-bg-subtle, rgba(255,255,255,0.06)); border: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,0.15)); border-radius: 6px; padding: 4px 10px; font-size: 12px; cursor: pointer; color: inherit; }
        .ts-preset-btn:hover { background: var(--dsw-alias-state-business-primary, #58a6ff); color: #000; border-color: transparent; font-weight: 600; }
        .ts-tier-box { border-left: 3px solid var(--dsw-alias-state-business-primary, #58a6ff); padding-left: 12px; margin-bottom: 12px; }
        .ts-tier-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
        .ts-pill { position: relative; display: inline-flex; align-items: center; gap: 5px; padding: 2px 6px; font-size: 11px; font-weight: 400; line-height: 1; color: var(--dsw-alias-label-secondary, #8b949e); background: transparent; border: none; border-radius: 4px; cursor: pointer; opacity: 0.85; transition: opacity 0.12s ease, background 0.12s ease; user-select: none; }
        .ts-pill:hover { opacity: 1; background: var(--dsw-alias-bg-subtle, rgba(255,255,255,0.04)); }
        .ts-pill-bolt { color: rgba(121,192,255,0.7); font-size: 11px; line-height: 1; }
        .ts-pill-num { font-variant-numeric: tabular-nums; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace); color: var(--dsw-alias-label-secondary, #8b949e); }
        .ts-pill-cost { font-variant-numeric: tabular-nums; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace); color: var(--dsw-alias-label-secondary, #8b949e); }
        .ts-pill-hint { display: inline-flex; align-items: center; gap: 2px; font-size: 10px; line-height: 1; font-weight: 400; color: var(--dsw-alias-label-tertiary, #8b949e); opacity: 0.7; }
        .ts-pill-sep { color: var(--dsw-alias-label-tertiary, #8b949e); opacity: 0.4; }
        .ts-delta { position: absolute; top: -16px; right: 0; z-index: 2; font-size: 10px; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace); font-variant-numeric: tabular-nums; line-height: 1; color: rgba(121,192,255,0.85); pointer-events: none; white-space: nowrap; animation: ts-delta-float 0.7s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        @keyframes ts-delta-float {
          0% { opacity: 0; transform: translateY(6px) scale(0.96); }
          18% { opacity: 1; transform: translateY(0) scale(1); }
          100% { opacity: 0; transform: translateY(-12px) scale(0.98); }
        }
        .ts-popover { position: absolute; bottom: calc(100% + 6px); left: 0; z-index: 1000; min-width: 220px; padding: 10px 12px; font-size: 11px; line-height: 1.5; color: var(--dsw-alias-label-secondary, #8b949e); background: var(--dsw-alias-bg-floating, #161b22); border: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,0.12)); border-radius: 6px; box-shadow: 0 4px 16px rgba(0,0,0,0.4); text-align: left; }
        .ts-popover-title { font-size: 11px; font-weight: 600; letter-spacing: 0.02em; color: var(--dsw-alias-label-muted, #8b949e); margin-bottom: 6px; }
        .ts-popover-row { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 2px 0; }
        .ts-popover-label { color: var(--dsw-alias-label-muted, #8b949e); }
        .ts-popover-value { font-variant-numeric: tabular-nums; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace); color: var(--dsw-alias-label-primary, #c9d1d9); }
        .ts-turn-tail { display: inline-flex; align-items: center; gap: 5px; margin-top: 6px; padding: 0; font-size: 11px; font-weight: 400; background: transparent; border: none; color: var(--dsw-alias-label-secondary, #8b949e); opacity: 0.85; }
        .ts-turn-tail-icon { color: rgba(121,192,255,0.7); font-weight: 500; }
        .ts-prune-badge { display: inline-flex; align-items: center; gap: 3px; padding: 0; border-radius: 0; font-size: 11px; font-weight: 400; background: transparent; border: none; color: var(--dsw-alias-label-secondary, #8b949e); opacity: 0.85; }
        .ts-tab-bar { display: flex; gap: 4px; border-bottom: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,0.1)); margin-bottom: 16px; }
        .ts-tab { background: transparent; border: none; border-bottom: 2px solid transparent; padding: 8px 12px; font-size: 13px; color: var(--dsw-alias-label-muted, #8b949e); cursor: pointer; }
        .ts-tab:hover { color: var(--dsw-alias-label-primary, #c9d1d9); }
        .ts-tab-active { color: var(--dsw-alias-state-business-primary, #58a6ff); border-bottom-color: var(--dsw-alias-state-business-primary, #58a6ff); font-weight: 600; }
        .ts-lens-list { max-height: 360px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
        .ts-lens-item { background: var(--dsw-alias-bg-subtle, rgba(255,255,255,0.04)); border: 1px solid var(--dsw-alias-border-subtle, rgba(255,255,255,0.1)); border-radius: 8px; padding: 10px 12px; }
        .ts-lens-badge { display: inline-flex; align-items: center; padding: 2px 8px; font-size: 11px; font-weight: 500; border-radius: 999px; background: var(--dsw-alias-bg-floating, rgba(255,255,255,0.08)); color: var(--dsw-alias-state-business-primary, #58a6ff); border: 1px solid var(--dsw-alias-border-subtle); }
        .ts-lens-slider { flex: 1; accent-color: var(--dsw-alias-state-business-primary, #58a6ff); }
      `;
      document.head.appendChild(style);
    }

    const PRESETS = {
      "9router": {
        name: "9Router Proxy",
        provider: "9router",
        customBaseUrl: "http://127.0.0.1:20128/v1/systemone",
        model: "oc/jev-1.13-free",
        modelTiers: {
          cheap: "gemini-2.5-flash, deepseek-chat",
          medium: "claude-3-5-haiku, gemini-2.5-pro",
          smart: "claude-3-7-sonnet, deepseek-reasoner",
        },
      },
      opencode: {
        name: "OpenCode Zen (Free)",
        provider: "opencode",
        customBaseUrl: "https://opencode.ai/zen/v1/systemone",
        model: "jev-1.13-free",
        modelTiers: {
          cheap: "deepseek-chat, gemini-2.5-flash",
          medium: "gemini-2.5-flash, deepseek-chat",
          smart: "deepseek-reasoner",
        },
      },
      openrouter: {
        name: "OpenRouter Fast Tier",
        provider: "openrouter",
        customBaseUrl: "https://openrouter.ai/api/v1",
        model: "deepseek/deepseek-chat",
        modelTiers: {
          cheap: "google/gemini-2.5-flash, deepseek/deepseek-chat",
          medium: "anthropic/claude-3-5-haiku",
          smart: "anthropic/claude-3-7-sonnet, deepseek/deepseek-r1",
        },
      },
      typesafe: {
        name: "TypeSafe Jev Engine",
        provider: "typesafe",
        customBaseUrl: "https://jev.typesafe.ai/v1",
        model: "jev-1.13-fast",
        modelTiers: {
          cheap: "jev-1.13-fast",
          medium: "jev-1.13-balanced",
          smart: "jev-1.13-deep",
        },
      },
      inception: {
        name: "Inception Labs (Mercury Decide)",
        provider: "inception",
        customBaseUrl: "https://api.inceptionlabs.ai/v1/decisions",
        model: "mercury-decide",
        modelTiers: {
          cheap: "mercury-decide",
          medium: "mercury-decide",
          smart: "mercury-decide",
        },
      },
      deepseek: {
        name: "DeepSeek Direct",
        provider: "custom",
        customBaseUrl: "https://api.deepseek.com/v1",
        model: "deepseek-chat",
        modelTiers: {
          cheap: "deepseek-chat",
          medium: "deepseek-chat",
          smart: "deepseek-reasoner",
        },
      },
      custom: {
        name: "Custom Jev Provider",
        provider: "custom",
        customBaseUrl: "http://127.0.0.1:20128/v1/systemone",
        model: "custom",
        modelTiers: {
          cheap: "custom-fast",
          medium: "custom-balanced",
          smart: "custom-deep",
        },
      },
    };

    // --- Rolling-number utility (odometer tick-up) ---
    function useRollingNumber(target, durationMs = 320) {
      const [display, setDisplay] = React.useState(target);
      const rafRef = React.useRef(null);
      const startRef = React.useRef({ val: target, ts: 0 });

      React.useEffect(() => {
        const from = display;
        if (from === target) return;
        const diff = target - from;
        if (diff === 0) return;
        startRef.current = { val: from, ts: performance.now() };
        const animate = (now) => {
          const elapsed = now - startRef.current.ts;
          const t = Math.min(elapsed / durationMs, 1);
          // cubic ease-out
          const ease = 1 - Math.pow(1 - t, 3);
          const current = Math.round(startRef.current.val + diff * ease);
          setDisplay(current);
          if (t < 1) {
            rafRef.current = requestAnimationFrame(animate);
          }
        };
        rafRef.current = requestAnimationFrame(animate);
        return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
      }, [target, durationMs]);

      return display;
    }

    // 1. In-Chat Composer Pill Component
    // Session-scoped slot: remounts per conversation. Primary counter shows
    // Orchestrator toggle icon next to the pill: session-scoped brain/worker routing.
    // GET /orchestrator?sessionId=... reads effective + override state;
    // POST with { sessionId, enabled } sets the per-conversation override.
    function OrchestratorToggle() {
      const rootRef = React.useRef(null);
      const [state, setState] = React.useState(null);
      const sessionId = () => {
        try {
          const container = rootRef.current?.closest("[data-conversation-session]");
          return container?.getAttribute("data-conversation-session") || null;
        } catch { return null; }
      };
      const refresh = React.useCallback(() => {
        const sid = sessionId();
        if (!sid) return;
        fetch(`/api/dsh-tokenslash/orchestrator?sessionId=${encodeURIComponent(sid)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (!data) return;
            const override = data.sessionEnabled === true || data.sessionEnabled === false ? data.sessionEnabled : null;
            setState({ moduleOn: Boolean(data.enabled), override, route: data.session?.route ?? null });
          })
          .catch(() => {});
      }, []);
      React.useEffect(() => { refresh(); const t = setInterval(refresh, 8000); return () => clearInterval(t); }, [refresh]);
      const moduleOn = state ? state.moduleOn === true : false;
      const on = state ? (state.override === null ? state.moduleOn : state.override) : false;
      const title = !state
        ? "Orchestrator"
        : !moduleOn
          ? "Orchestrator disabled in settings (menu)"
          : (on ? "Orchestrator on: cheap steps route to the worker" : "Orchestrator off for this conversation");
      const toggle = () => {
        if (!moduleOn) return;
        const sid = sessionId();
        if (!sid) return;
        fetch("/api/dsh-tokenslash/orchestrator", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sessionId: sid, enabled: !on }),
        }).then(() => refresh()).catch(() => {});
      };
      return React.createElement(
        "button",
        {
          ref: rootRef,
          onClick: moduleOn ? toggle : undefined,
          disabled: !moduleOn,
          "aria-disabled": !moduleOn,
          title,
          style: {
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            width: "22px", height: "22px", borderRadius: "6px", cursor: moduleOn ? "pointer" : "not-allowed",
            border: "1px solid var(--dsw-alias-border-subtle)",
            background: moduleOn && on ? "var(--dsw-alias-bg-brand-subtle, rgba(88,166,255,0.15))" : "transparent",
            color: "var(--dsw-alias-label-secondary)",
            opacity: moduleOn ? (on ? 1 : 0.6) : 0.3,
            padding: 0, fontSize: "12px", lineHeight: 1,
          },
        },
        "⇄"
      );
    }

    // per-chat savings (sessionTokensSaved) tracked by the backend per agentId.
    // All-time totals are shown in the popover as secondary info.
    function TokenSlashComposerPill() {
      const [stats, setStats] = React.useState(null);
      const [open, setOpen] = React.useState(false);
      const [delta, setDelta] = React.useState(null);
      const rootRef = React.useRef(null);
      const prevTokensRef = React.useRef(0);
      const deltaKeyRef = React.useRef(0);

      React.useEffect(() => {
        const fetchTelemetry = () => {
          let sessionId = null;
          try {
            const container = rootRef.current?.closest("[data-conversation-session]");
            sessionId = container?.getAttribute("data-conversation-session") || null;
            if (!sessionId) {
              const all = document.querySelectorAll("[data-conversation-session]");
              if (all.length === 1) sessionId = all[0].getAttribute("data-conversation-session");
            }
          } catch {
            sessionId = null;
          }

          const qs = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : "";
          fetch(`/api/dsh-tokenslash/stats${qs}`)
            .then((r) => r.json())
            .then((data) => {
              if (data && typeof data.totalTokensSaved === "number") {
                const sessionTokens = typeof data.sessionTokensSaved === "number"
                  ? data.sessionTokensSaved
                  : 0;
                const prev = prevTokensRef.current;
                if (prev > 0 && sessionTokens > prev) {
                  const diff = sessionTokens - prev;
                  deltaKeyRef.current += 1;
                  setDelta({ value: diff, key: deltaKeyRef.current });
                  setTimeout(() => setDelta((d) => d && d.key === deltaKeyRef.current ? null : d), 750);
                }
                prevTokensRef.current = sessionTokens;
                setStats(data);
              }
            })
            .catch(() => {});
        };
        fetchTelemetry();
        const interval = setInterval(fetchTelemetry, 4000);
        return () => clearInterval(interval);
      }, []);

      React.useEffect(() => {
        if (!open) return;
        const onDown = (e) => {
          if (rootRef.current && rootRef.current.contains(e.target)) return;
          setOpen(false);
        };
        const onKey = (e) => {
          if (e.key === "Escape") setOpen(false);
        };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
          document.removeEventListener("mousedown", onDown);
          document.removeEventListener("keydown", onKey);
        };
      }, [open]);

      const totalTokens = stats ? stats.totalTokensSaved : 0;
      const sessionTokens = stats ? (stats.sessionTokensSaved || 0) : 0;
      const rollingTokens = useRollingNumber(sessionTokens, 320);
      const savedUsd = stats ? stats.estimatedCostSavedUsd : "0.00";
      const chatUsdStr = stats ? (stats.sessionEstimatedCostSavedUsd || "0.00") : "0.00";
      const isPruning = stats?.lastPruneEvent && (Date.now() - stats.lastPruneEvent.at < 60000);
      const pruneCount = stats?.lastPruneEvent?.toolsCount || 0;
      const tokMode = stats?.tokenizerMode || null;
      const tooltip = `TokenSlash active. This chat: ${sessionTokens.toLocaleString()} tokens saved ($${chatUsdStr}). All-time: ${totalTokens.toLocaleString()} tokens ($${savedUsd}). Subagents routed: ${stats?.subagentsDecoupledCount || 0}, Tools pruned: ${stats?.toolsPrunedCount || 0}, Tokenizer: ${tokMode || "unknown"} (${stats?.bpeEventCount || 0} BPE / ${stats?.fallbackEventCount || 0} fallback)${isPruning ? ` (Recently pruned ${pruneCount} tools)` : ""}`;

      // Format delta as compact string: +1.4k or +320
      const fmtDelta = (v) => v >= 1000 ? `+${(v / 1000).toFixed(1)}k` : `+${v}`;

      return React.createElement(
        "div",
        { ref: rootRef, className: "ts-pill", title: tooltip, onClick: () => setOpen((v) => !v) },
        React.createElement("span", { className: "ts-pill-bolt" }, "⚡"),
        React.createElement(
          "span",
          { className: "ts-pill-num" },
          `${rollingTokens.toLocaleString()} saved`
        ),
        React.createElement("span", { className: "ts-pill-sep" }, "·"),
        React.createElement("span", { className: "ts-pill-cost" }, `$${chatUsdStr}`),
        tokMode && React.createElement(
          "span",
          { className: "ts-pill-hint", title: `${stats?.bpeEventCount || 0} BPE / ${stats?.fallbackEventCount || 0} fallback` },
          tokMode === "bpe" ? "BPE" : tokMode.toUpperCase()
        ),
        delta && React.createElement("span", { className: "ts-delta", key: delta.key }, fmtDelta(delta.value)),
        open && React.createElement(
          "div",
          { className: "ts-popover", onMouseDown: (e) => e.stopPropagation() },
          React.createElement("div", { className: "ts-popover-title" }, "TokenSlash"),
          React.createElement(
            "div",
            { className: "ts-popover-row" },
            React.createElement("span", { className: "ts-popover-label" }, "This chat"),
            React.createElement("span", { className: "ts-popover-value" }, `${sessionTokens.toLocaleString()} tokens · $${chatUsdStr}`)
          ),
          React.createElement(
            "div",
            { className: "ts-popover-row" },
            React.createElement("span", { className: "ts-popover-label" }, "All-time"),
            React.createElement("span", { className: "ts-popover-value" }, `${totalTokens.toLocaleString()} tokens · $${savedUsd}`)
          ),
          React.createElement(
            "div",
            { className: "ts-popover-row" },
            React.createElement("span", { className: "ts-popover-label" }, "Tokenizer"),
            React.createElement(
              "span",
              { className: "ts-popover-value" },
              `${tokMode || "unknown"} · ${stats?.bpeEventCount || 0} BPE / ${stats?.fallbackEventCount || 0} fallback`
            )
          ),
          React.createElement(
            "div",
            { className: "ts-popover-row" },
            React.createElement("span", { className: "ts-popover-label" }, "Recently pruned"),
            React.createElement("span", { className: "ts-popover-value" }, `${isPruning ? pruneCount : 0} tools`)
          ),
          React.createElement(
            "div",
            { className: "ts-popover-row" },
            React.createElement("span", { className: "ts-popover-label" }, "Subagents routed"),
            React.createElement("span", { className: "ts-popover-value" }, `${stats?.subagentsDecoupledCount || 0}`)
          )
        )
      );
    }

    // 4. Turn Tail Component (Appended to conversation turn end)
    function TokenSlashTurnTail({ turn } = {}) {
      const [stats, setStats] = React.useState(null);

      React.useEffect(() => {
        fetch("/api/dsh-tokenslash/stats")
          .then((r) => r.json())
          .then((data) => {
            if (data && typeof data.totalTokensSaved === "number") {
              setStats(data);
            }
          })
          .catch(() => {});
      }, [turn]);

      if (!stats || stats.totalTokensSaved === 0) return null;

      const lastPrune = stats.lastPruneEvent;
      const wasPrunedInTurn = lastPrune && (Date.now() - lastPrune.at < 120000);

      return React.createElement(
        "div",
        { className: "ts-turn-tail" },
        React.createElement("span", { className: "ts-turn-tail-icon" }, "⚡ TokenSlash:"),
        wasPrunedInTurn && React.createElement(
          "span",
          { className: "ts-prune-badge", title: `${lastPrune.toolsCount} tools, ${lastPrune.sectionsCount} sections removed (${lastPrune.tokensSaved} tokens)` },
          `Pruned ${lastPrune.toolsCount} tools (${lastPrune.tokensSaved} tks saved)`
        ),
        React.createElement("span", null, `Cumulative ${stats.totalTokensSaved.toLocaleString()} tokens pruned & routed · $${stats.estimatedCostSavedUsd}`)
      );
    }

    // Recent subagent routing notice. Keep this inline so ModuleLoader does not need to parse JSX.
    const SUBAGENT_MODEL_MAX_AGE_MS = 60_000;
    const SUBAGENT_TIER_COLORS = {
      cheap: "#3fb950",
      medium: "#58a6ff",
      smart: "#bc8cff",
      extreme: "#f85149",
    };

    function SubagentModelNotice() {
      const [pick, setPick] = React.useState(null);

      React.useEffect(() => {
        let cancelled = false;
        let timer = null;
        const load = () => fetch("/api/dsh-tokenslash/subagent-model", {
          credentials: "include",
          headers: { "Content-Type": "application/json" },
        })
          .then((response) => response.ok ? response.json() : null)
          .then((data) => {
            if (cancelled) return;
            const timestamp = Number(data?.timestamp);
            setPick(data?.model && timestamp && Date.now() - timestamp <= SUBAGENT_MODEL_MAX_AGE_MS ? data : null);
          })
          .catch(() => { if (!cancelled) setPick(null); });

        load();
        timer = setInterval(load, 10_000);
        return () => { cancelled = true; clearInterval(timer); };
      }, []);

      if (!pick) return null;
      const tier = pick.tier || "unknown";
      return React.createElement(
        "div",
        {
          style: {
            display: "inline-flex", alignItems: "center", gap: "6px",
            background: "var(--dsw-alias-bg-subtle)", borderRadius: "8px",
            padding: "6px 12px", fontSize: "12px",
            color: "var(--dsw-alias-label-secondary)",
          },
        },
        React.createElement("span", { style: { width: "6px", height: "6px", borderRadius: "50%", background: SUBAGENT_TIER_COLORS[tier] || "var(--dsw-alias-label-secondary)", flexShrink: 0 } }),
        React.createElement("span", null, `Subagent routed to ${pick.model} (tier: ${tier})`)
      );
    }

    function PlanCompleteChip({ turn } = {}) {
      const [plan, setPlan] = React.useState(null);
      const rootRef = React.useRef(null);

      React.useEffect(() => {
        let cancelled = false;
        let timer = null;
        const load = () => {
          let sessionId = null;
          try {
            const container = rootRef.current?.closest("[data-conversation-session]");
            sessionId = container?.getAttribute("data-conversation-session") || null;
            if (!sessionId) {
              const all = document.querySelectorAll("[data-conversation-session]");
              if (all.length === 1) sessionId = all[0].getAttribute("data-conversation-session");
            }
          } catch { sessionId = null; }
          if (!sessionId) { if (!cancelled) setPlan(null); return; }
          fetch(`/api/dsh-tokenslash/orchestrator?sessionId=${encodeURIComponent(sessionId)}`, { credentials: "include" })
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => { if (!cancelled) setPlan(data?.routeSummary && Number(data.routeSummary.routedToWorker) > 0 ? data.routeSummary : null); })
            .catch(() => { if (!cancelled) setPlan(null); });
        };
        load();
        timer = setInterval(load, 10_000);
        return () => { cancelled = true; clearInterval(timer); };
      }, [turn]);

      if (!plan) return null;
      const turnNo = Number(turn && (turn.turn ?? turn));
      if (Number.isFinite(turnNo) && plan.turn !== undefined && Number(plan.turn) !== turnNo) return null;
      const routed = Number(plan.routedToWorker) || 0;
      if (routed <= 0) return null;
      const label = `routed ${routed} step${routed === 1 ? "" : "s"} to cheap model`;
      return React.createElement(
        "div",
        {
          ref: rootRef,
          title: plan.reason ? `Turn ${plan.turn} finished (${plan.reason})` : "Brain/worker routing for this turn",
          style: {
            display: "inline-flex", alignItems: "center", gap: "6px",
            background: "var(--dsw-alias-bg-subtle)", borderRadius: "8px",
            padding: "6px 12px", fontSize: "12px",
            color: "var(--dsw-alias-label-secondary)",
          },
        },
        React.createElement("span", {
          style: {
            width: "6px", height: "6px", borderRadius: "50%",
            background: "var(--dsw-alias-state-success-primary, #2ea043)", flexShrink: 0,
          },
        }),
        React.createElement("span", null, label)
      );
    }

    // Searchable dropdown component
    function SearchableDropdown({ placeholder, value, options, onSelect, style, className, allowCustom = false, onChangeCustom }) {
      const [open, setOpen] = React.useState(false);
      const [query, setQuery] = React.useState("");
      const containerRef = React.useRef(null);

      React.useEffect(() => {
        function handleClickOutside(event) {
          if (containerRef.current && !containerRef.current.contains(event.target)) {
            setOpen(false);
          }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
      }, []);

      const filtered = (options || []).filter((opt) => {
        const label = opt.label || opt.id || "";
        const sub = opt.sub || "";
        const searchTarget = `${label} ${sub}`.toLowerCase();
        return searchTarget.includes((query || "").toLowerCase());
      });

      return React.createElement(
        "div",
        {
          ref: containerRef,
          style: { position: "relative", display: "inline-block", ...style },
          className: className || "",
        },
        React.createElement("input", {
          className: "ts-input",
          style: { width: "100%", cursor: allowCustom ? "text" : "pointer" },
          placeholder: placeholder || "Search or select model...",
          value: open ? query : (value || ""),
          onFocus: () => {
            setOpen(true);
            setQuery(allowCustom ? (value || "") : "");
          },
          onChange: (e) => {
            setQuery(e.target.value);
            setOpen(true);
            if (allowCustom && typeof onChangeCustom === "function") {
              onChangeCustom(e.target.value);
            }
          },
        }),
        open && React.createElement(
          "div",
          {
            style: {
              position: "absolute",
              top: "calc(100% + 4px)",
              left: 0,
              right: 0,
              maxHeight: "220px",
              overflowY: "auto",
              background: "var(--dsw-alias-bg-floating, #161b22)",
              border: "1px solid var(--dsw-alias-border-subtle, #30363d)",
              borderRadius: "6px",
              zIndex: 1000,
              boxShadow: "0 8px 24px rgba(0,0,0,0.6)",
            },
          },
          filtered.length === 0
            ? React.createElement(
                "div",
                { style: { padding: "8px 12px", fontSize: "12px", color: "var(--dsw-alias-label-muted, #8b949e)" } },
                "No matching models"
              )
            : filtered.map((opt) =>
                React.createElement(
                  "div",
                  {
                    key: opt.id,
                    style: {
                      padding: "8px 12px",
                      fontSize: "12px",
                      cursor: "pointer",
                      color: "var(--dsw-alias-label-primary, #c9d1d9)",
                      borderBottom: "1px solid rgba(255,255,255,0.05)",
                    },
                    onMouseDown: (e) => {
                      e.preventDefault();
                      onSelect(opt.id);
                      setOpen(false);
                      setQuery("");
                    },
                    onMouseEnter: (e) => {
                      e.currentTarget.style.background = "var(--dsw-alias-bg-hover, rgba(255,255,255,0.08))";
                    },
                    onMouseLeave: (e) => {
                      e.currentTarget.style.background = "transparent";
                    },
                  },
                  React.createElement("div", { style: { fontWeight: "500" } }, opt.label || opt.id),
                  opt.sub ? React.createElement("div", { style: { fontSize: "10px", color: "var(--dsw-alias-label-muted, #8b949e)" } }, opt.sub) : null
                )
              )
        )
      );
    }

    function formatRelativeTime(ts) {
      if (!ts) return "";
      const diffSec = Math.floor((Date.now() - Number(ts)) / 1000);
      if (Number.isNaN(diffSec) || diffSec < 0) return "just now";
      if (diffSec < 60) return `${diffSec}s ago`;
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHours = Math.floor(diffMin / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      const diffDays = Math.floor(diffHours / 24);
      return `${diffDays}d ago`;
    }

    function DecisionLensPanel() {
      const [history, setHistory] = React.useState([]);
      const [lensConfig, setLensConfig] = React.useState({
        decoupleThreshold: 0.85,
        observationMaskMinChars: 800,
      });
      const [saveStatus, setSaveStatus] = React.useState(null);
      const [saving, setSaving] = React.useState(false);

      React.useEffect(() => {
        fetch("/api/dsh-tokenslash/config")
          .then((r) => r.json())
          .then((data) => {
            if (data && data.config) {
              setLensConfig((prev) => ({
                ...prev,
                ...data.config,
              }));
            }
          })
          .catch(() => {});

        fetch("/api/dsh-tokenslash/history?limit=50")
          .then((r) => r.json())
          .then((data) => {
            if (data && Array.isArray(data.history)) {
              setHistory(data.history);
            }
          })
          .catch(() => {});
      }, []);

      const handleSaveThresholds = async () => {
        setSaving(true);
        setSaveStatus(null);
        try {
          const res = await fetch("/api/dsh-tokenslash/save", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(lensConfig),
          });
          const data = await res.json();
          if (data && data.ok) {
            setSaveStatus({ ok: true, text: "Thresholds saved successfully." });
          } else {
            setSaveStatus({
              ok: false,
              text: `Save failed: ${(data && data.error) || "Server error"}`,
            });
          }
        } catch (e) {
          setSaveStatus({ ok: false, text: `Save failed: ${e.message}` });
        } finally {
          setSaving(false);
        }
      };

      const decoupleVal =
        typeof lensConfig.decoupleThreshold === "number"
          ? lensConfig.decoupleThreshold
          : 0.85;
      const maskVal =
        typeof lensConfig.observationMaskMinChars === "number"
          ? lensConfig.observationMaskMinChars
          : 800;

      return React.createElement(
        "div",
        null,
        // Threshold Sliders Section
        React.createElement(
          "div",
          { className: "ts-section" },
          React.createElement("div", { className: "ts-section-title" }, "Decision Thresholds"),
          React.createElement(
            "div",
            { className: "ts-row" },
            React.createElement("span", { className: "ts-label" }, "Decouple Threshold:"),
            React.createElement("input", {
              type: "range",
              className: "ts-lens-slider",
              min: 0.5,
              max: 0.99,
              step: 0.01,
              value: decoupleVal,
              onChange: (e) =>
                setLensConfig({
                  ...lensConfig,
                  decoupleThreshold: parseFloat(e.target.value),
                }),
            }),
            React.createElement(
              "span",
              {
                style: {
                  minWidth: "48px",
                  textAlign: "right",
                  fontFamily: "var(--ds-font-family-code, monospace)",
                  fontVariantNumeric: "tabular-nums",
                  fontSize: "12px",
                },
              },
              decoupleVal.toFixed(2)
            )
          ),
          React.createElement(
            "div",
            { className: "ts-row" },
            React.createElement("span", { className: "ts-label" }, "Obs Mask Min Chars:"),
            React.createElement("input", {
              type: "range",
              className: "ts-lens-slider",
              min: 200,
              max: 5000,
              step: 50,
              value: maskVal,
              onChange: (e) =>
                setLensConfig({
                  ...lensConfig,
                  observationMaskMinChars: parseInt(e.target.value, 10),
                }),
            }),
            React.createElement(
              "span",
              {
                style: {
                  minWidth: "64px",
                  textAlign: "right",
                  fontFamily: "var(--ds-font-family-code, monospace)",
                  fontVariantNumeric: "tabular-nums",
                  fontSize: "12px",
                },
              },
              `${maskVal} chars`
            )
          ),
          React.createElement(
            "div",
            { style: { display: "flex", alignItems: "center", gap: "12px", marginTop: "12px" } },
            React.createElement(
              "button",
              {
                className: "ts-button ts-button-primary",
                onClick: handleSaveThresholds,
                disabled: saving,
              },
              saving ? "Saving..." : "Save Thresholds"
            ),
            saveStatus &&
              React.createElement(
                "span",
                {
                  style: {
                    fontSize: "12px",
                    color: saveStatus.ok
                      ? "var(--dsw-alias-state-business-primary, #58a6ff)"
                      : "var(--dsw-alias-label-danger, #f85149)",
                  },
                },
                saveStatus.text
              )
          )
        ),
        // Decision History Section
        React.createElement(
          "div",
          { className: "ts-section" },
          React.createElement(
            "div",
            { className: "ts-section-title" },
            "Recent Decision Telemetry",
            React.createElement(
              "span",
              {
                style: {
                  fontSize: "11px",
                  fontWeight: "normal",
                  color: "var(--dsw-alias-label-muted, #8b949e)",
                  fontVariantNumeric: "tabular-nums",
                },
              },
              `${history.length} events`
            )
          ),
          history.length === 0
            ? React.createElement(
                "div",
                {
                  style: {
                    padding: "16px 0",
                    textAlign: "center",
                    fontSize: "12px",
                    color: "var(--dsw-alias-label-muted, #8b949e)",
                  },
                },
                "No decision history recorded yet."
              )
            : React.createElement(
                "div",
                { className: "ts-lens-list" },
                history.slice().reverse().map((entry, index) => {
                  const metaPills = [];
                  if (entry.confidence !== undefined && entry.confidence !== null) {
                    metaPills.push(
                      `confidence: ${
                        typeof entry.confidence === "number"
                          ? entry.confidence.toFixed(2)
                          : entry.confidence
                      }`
                    );
                  }
                  if (entry.threshold !== undefined && entry.threshold !== null) {
                    metaPills.push(`threshold: ${entry.threshold}`);
                  }
                  if (entry.model) {
                    metaPills.push(`model: ${entry.model}`);
                  }
                  if (entry.tier) {
                    metaPills.push(`tier: ${entry.tier}`);
                  }

                  return React.createElement(
                    "div",
                    {
                      key: entry.timestamp ? `${entry.timestamp}-${index}` : index,
                      className: "ts-lens-item",
                    },
                    React.createElement(
                      "div",
                      { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } },
                      React.createElement(
                        "div",
                        { style: { display: "flex", alignItems: "center", gap: "8px" } },
                        React.createElement("span", { className: "ts-lens-badge" }, entry.type || "triage"),
                        React.createElement(
                          "span",
                          {
                            style: {
                              fontFamily: "var(--ds-font-family-code, monospace)",
                              fontVariantNumeric: "tabular-nums",
                              fontSize: "12px",
                              fontWeight: "600",
                              color: "var(--dsw-alias-state-business-primary, #58a6ff)",
                            },
                          },
                          `${
                            typeof entry.savedTokens === "number"
                              ? entry.savedTokens.toLocaleString()
                              : entry.savedTokens || 0
                          } tokens saved`
                        )
                      ),
                      React.createElement(
                        "span",
                        {
                          style: {
                            fontSize: "11px",
                            color: "var(--dsw-alias-label-muted, #8b949e)",
                            fontVariantNumeric: "tabular-nums",
                          },
                        },
                        formatRelativeTime(entry.timestamp)
                      )
                    ),
                    metaPills.length > 0 &&
                      React.createElement(
                        "div",
                        { style: { display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "4px" } },
                        metaPills.map((m, mIdx) =>
                          React.createElement(
                            "span",
                            {
                              key: mIdx,
                              style: {
                                fontSize: "11px",
                                padding: "1px 6px",
                                borderRadius: "4px",
                                background: "rgba(255, 255, 255, 0.05)",
                                color: "var(--dsw-alias-label-secondary, #8b949e)",
                                fontFamily: "var(--ds-font-family-code, monospace)",
                              },
                            },
                            m
                          )
                        )
                      )
                  );
                })
              )
        )
      );
    }

    // Settings View
    function TokenSlashView() {
      const [stats, setStats] = React.useState({
        totalTokensSaved: 0,
        estimatedCostSavedUsd: "0.00",
        subagentsDecoupledCount: 0,
        toolsPrunedCount: 0,
        outputsCompactedCount: 0,
      });

      const [config, setConfig] = React.useState({
        enabled: true,
        provider: "opencode",
        customBaseUrl: "https://opencode.ai/v1/systemone",
        apiKey: "",
        model: "jev-1.13-free",
        decoupleThreshold: 0.85,
        modelTiers: {
          cheap: "gemini-2.5-flash, deepseek-chat, gpt-4o-mini",
          medium: "gemini-2.5-pro, claude-3-5-haiku",
          smart: "deepseek-reasoner, claude-3-7-sonnet, gpt-4o",
          extreme: "",
        },
        toolPruningMode: "normal",
        pinnedTools: [],
        failOpen: true,
        disableCheapThinking: true,
        modules: {
          subagentRouting: true,
          forkDecoupling: true,
          toolPruning: true,
          toolPruningMode: "normal",
          promptPruning: true,
          compaction: true,
          outputCompacting: true,
          goalGuard: true,
          orchestrator: false,
        },
        orchestrator: {
          plannerModel: "",
          executorModel: "",
          plannerEffort: "",
          executorEffort: "",
          workerStepCap: 3,
        },
      });

      const [harnessModels, setHarnessModels] = React.useState([]);
      const [modelSearch, setModelSearch] = React.useState("");
      const filteredModels = harnessModels.filter((m) =>
        (m.displayName || m.id).toLowerCase().includes(modelSearch.toLowerCase())
      );
      const [testStatus, setTestStatus] = React.useState(null);
      const [testing, setTesting] = React.useState(false);
      const [activeTab, setActiveTab] = React.useState("general");

      const loadHarnessModels = () => {
        fetch("/api/dsh-tokenslash/harness-models")
          .then((r) => r.json())
          .then((data) => {
            if (data && Array.isArray(data.models)) {
              setHarnessModels(data.models);
            }
          })
          .catch(() => {});
      };

      React.useEffect(() => {
        fetch("/api/dsh-tokenslash/config")
          .then((r) => r.json())
          .then((data) => {
            if (data && data.config) {
              setConfig((prev) => ({
                ...prev,
                ...data.config,
                modelTiers: { ...prev.modelTiers, ...(data.config.modelTiers || {}) },
                modules: { ...prev.modules, ...(data.config.modules || {}) },
                orchestrator: { ...prev.orchestrator, ...(data.config.orchestrator || {}) },
              }));
            }
          })
          .catch(() => {});

        fetch("/api/dsh-tokenslash/stats")
          .then((r) => r.json())
          .then((data) => {
            if (data && typeof data.totalTokensSaved === "number") {
              setStats(data);
            }
          })
          .catch(() => {});

        loadHarnessModels();
      }, []);

      const applyPreset = (presetKey) => {
        const p = PRESETS[presetKey];
        if (!p) return;
        setConfig((prev) => ({
          ...prev,
          provider: p.provider,
          customBaseUrl: p.customBaseUrl,
          model: p.model || prev.model,
          modelTiers: p.modelTiers ? { ...p.modelTiers } : prev.modelTiers,
        }));
        setTestStatus(`Loaded preset: ${p.name} (endpoint & model updated)`);
      };

      const handleTest = async () => {
        setTesting(true);
        setTestStatus("Testing triage endpoint...");
        try {
          const res = await fetch("/api/dsh-tokenslash/test", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(config),
          });
          const data = await res.json();
          if (data.ok) {
            setTestStatus(`Connected in ${data.latencyMs || 0}ms (Model: ${data.model || config.model})`);
          } else {
            setTestStatus(`Failed: ${data.message || data.error || "Unknown error"}`);
          }
        } catch (e) {
          setTestStatus(`Error: ${e.message}`);
        } finally {
          setTesting(false);
        }
      };

      const handleSave = async () => {
        try {
          const res = await fetch("/api/dsh-tokenslash/save", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(config),
          });
          const data = await res.json();
          if (data.ok) {
            setTestStatus("Settings saved successfully.");
          } else {
            setTestStatus(`Save failed: ${data.error || "Server error"}`);
          }
        } catch (e) {
          setTestStatus(`Save failed: ${e.message}`);
        }
      };

      const addModelToTier = (tierKey, modelId) => {
        if (!modelId) return;
        const current = (config.modelTiers?.[tierKey] || "").trim();
        const parts = current ? current.split(",").map((s) => s.trim()).filter(Boolean) : [];
        if (!parts.includes(modelId)) {
          parts.unshift(modelId);
          setConfig({
            ...config,
            modelTiers: {
              ...config.modelTiers,
              [tierKey]: parts.join(", "),
            },
          });
        }
      };

      return React.createElement(
        "div",
        { className: "ts-container" },
        // Header
        React.createElement(
          "div",
          { className: "ts-header" },
          React.createElement("h2", { className: "ts-title" }, "⚡ TokenSlash - System One Token Optimization", React.createElement("span", { className: "ts-badge" }, config.enabled ? "Active" : "Disabled")),
          React.createElement("p", { className: "ts-desc" }, "Automated subagent model classifier & routing, tool pruning, and output compaction via System One Jev triage.")
        ),
        // Tab Bar
        React.createElement(
          "div",
          { className: "ts-tab-bar" },
          React.createElement(
            "button",
            {
              type: "button",
              className: `ts-tab ${activeTab === "general" ? "ts-tab-active" : ""}`,
              "data-tab": "general",
              onClick: () => setActiveTab("general"),
            },
            "General"
          ),
          React.createElement(
            "button",
            {
              type: "button",
              className: `ts-tab ${activeTab === "lens" ? "ts-tab-active" : ""}`,
              "data-tab": "lens",
              onClick: () => setActiveTab("lens"),
            },
            "Decision Lens"
          )
        ),
        activeTab === "lens"
          ? React.createElement(DecisionLensPanel, null)
          : React.createElement(
              React.Fragment,
              null,
              // Stats Grid
        React.createElement(
          "div",
          { className: "ts-grid" },
          React.createElement(
            "div",
            { className: "ts-stat-card" },
            React.createElement("div", { className: "ts-stat-value" }, (stats.totalTokensSaved || 0).toLocaleString()),
            React.createElement("div", { className: "ts-stat-label" }, "Tokens Saved")
          ),
          React.createElement(
            "div",
            { className: "ts-stat-card" },
            React.createElement("div", { className: "ts-stat-value" }, "$" + (stats.estimatedCostSavedUsd || "0.00")),
            React.createElement("div", { className: "ts-stat-label" }, "Estimated Cost Saved")
          ),
          React.createElement(
            "div",
            { className: "ts-stat-card" },
            React.createElement("div", { className: "ts-stat-value" }, stats.subagentsDecoupledCount || 0),
            React.createElement("div", { className: "ts-stat-label" }, "Subagents Routed")
          ),
          React.createElement(
            "div",
            { className: "ts-stat-card" },
            React.createElement("div", { className: "ts-stat-value" }, stats.toolsPrunedCount || 0),
            React.createElement("div", { className: "ts-stat-label" }, "Tool Calls Pruned")
          ),
          React.createElement(
            "div",
            { className: "ts-stat-card" },
            React.createElement("div", { className: "ts-stat-value" }, stats.outputsCompactedCount || 0),
            React.createElement("div", { className: "ts-stat-label" }, "Outputs Compacted")
          )
        ),
        // Section: Presets & Custom Provider
        React.createElement(
          "div",
          { className: "ts-section" },
          React.createElement("div", { className: "ts-section-title" }, "1. Jev Provider Configuration & Presets"),
          React.createElement(
            "div",
            { className: "ts-preset-group" },
            Object.keys(PRESETS).map((key) =>
              React.createElement(
                "button",
                {
                  key,
                  type: "button",
                  className: "ts-preset-btn",
                  onClick: () => applyPreset(key),
                },
                PRESETS[key].name
              )
            )
          ),
          React.createElement(
            "div",
            { className: "ts-row" },
            React.createElement("span", { className: "ts-label" }, "Provider Type:"),
            React.createElement(
              "select",
              {
                className: "ts-select",
                value: config.provider,
                onChange: (e) => {
                  const key = e.target.value;
                  const preset = PRESETS[key];
                  if (preset) {
                    applyPreset(key);
                  } else {
                    setConfig({ ...config, provider: key });
                  }
                },
              },
              React.createElement("option", { value: "custom" }, "Custom Jev Provider / Proxy"),
              React.createElement("option", { value: "opencode" }, "OpenCode Zen (Free)"),
              React.createElement("option", { value: "9router" }, "9Router Proxy"),
              React.createElement("option", { value: "openrouter" }, "OpenRouter Fast Tier"),
              React.createElement("option", { value: "typesafe" }, "TypeSafe Jev Engine"),
              React.createElement("option", { value: "inception" }, "Inception Labs (Mercury Decide)")
            )
          ),
          React.createElement(
            "div",
            { className: "ts-row" },
            React.createElement("span", { className: "ts-label" }, "Base URL:"),
            React.createElement("input", {
              className: "ts-input",
              placeholder: "http://127.0.0.1:20128/v1/systemone",
              value: config.customBaseUrl,
              onChange: (e) => setConfig({ ...config, customBaseUrl: e.target.value }),
            })
          ),
          React.createElement(
            "div",
            { className: "ts-row" },
            React.createElement("span", { className: "ts-label" }, "API Key:"),
            React.createElement("input", {
              type: "password",
              className: "ts-input",
              placeholder: "Optional for custom local servers or free tiers",
              value: config.apiKey,
              onChange: (e) => setConfig({ ...config, apiKey: e.target.value }),
            })
          ),
          React.createElement(
            "div",
            { className: "ts-row" },
            React.createElement("span", { className: "ts-label" }, "Triage Model:"),
            React.createElement(SearchableDropdown, {
              placeholder: "e.g. oc/jev-1.13-free, jev-1.13-fast, deepseek-chat",
              value: config.model,
              allowCustom: true,
              style: { flex: 1 },
              options: [
                { id: "oc/jev-1.13-free", label: "oc/jev-1.13-free", sub: "9Router / OpenCode" },
                { id: "jev-1.13-free", label: "jev-1.13-free", sub: "OpenCode Zen" },
                { id: "jev-1.13-fast", label: "jev-1.13-fast", sub: "TypeSafe" },
                ...harnessModels.map((m) => ({ id: m.id, label: m.displayName || m.id, sub: m.provider })),
              ],
              onSelect: (selectedId) => setConfig({ ...config, model: selectedId }),
              onChangeCustom: (typedValue) => setConfig({ ...config, model: typedValue }),
            })
          )
        ),
        // Section: Subagent Model Classifier Tiers with Harness Model Dropdowns
        React.createElement(
          "div",
          { className: "ts-section" },
          React.createElement(
            "div",
            { className: "ts-section-title" },
            React.createElement("span", null, "2. Subagent Model Classifier Tiers (Synced with Harness)"),
            React.createElement(
              "button",
              {
                type: "button",
                className: "ts-button",
                style: { padding: "2px 8px", fontSize: "11px" },
                onClick: loadHarnessModels,
              },
              "↻ Sync Models"
            )
          ),
          React.createElement("p", { className: "ts-desc", style: { marginBottom: "14px" } }, "Select or search a registered harness model to prepend to a tier, or type comma-separated models:"),
          // Cheap Tier
          React.createElement(
            "div",
            { className: "ts-tier-box", style: { borderLeftColor: "#3fb950" } },
            React.createElement(
              "div",
              { className: "ts-tier-header" },
              React.createElement("span", { style: { color: "#3fb950", fontWeight: "600", fontSize: "13px" } }, "Cheap (Leaf Tasks / Simple Fast Queries — Thinking Disabled)"),
              React.createElement(SearchableDropdown, {
                placeholder: "+ Search & add model...",
                value: "",
                style: { width: "240px" },
                options: harnessModels.map((m) => ({ id: m.id, label: m.displayName || m.id, sub: m.provider })),
                onSelect: (modelId) => addModelToTier("cheap", modelId),
              })
            ),
            React.createElement("input", {
              className: "ts-input",
              placeholder: "e.g. gemini-2.5-flash, deepseek-chat",
              value: config.modelTiers?.cheap || "",
              onChange: (e) => setConfig({
                ...config,
                modelTiers: { ...config.modelTiers, cheap: e.target.value },
              }),
            })
          ),
          // Medium Tier
          React.createElement(
            "div",
            { className: "ts-tier-box", style: { borderLeftColor: "#58a6ff" } },
            React.createElement(
              "div",
              { className: "ts-tier-header" },
              React.createElement("span", { style: { color: "#58a6ff", fontWeight: "600", fontSize: "13px" } }, "Medium (Balanced / Scoped Edits & Reviews)"),
              React.createElement(SearchableDropdown, {
                placeholder: "+ Search & add model...",
                value: "",
                style: { width: "240px" },
                options: harnessModels.map((m) => ({ id: m.id, label: m.displayName || m.id, sub: m.provider })),
                onSelect: (modelId) => addModelToTier("medium", modelId),
              })
            ),
            React.createElement("input", {
              className: "ts-input",
              placeholder: "e.g. gemini-2.5-pro, claude-3-5-haiku",
              value: config.modelTiers?.medium || "",
              onChange: (e) => setConfig({
                ...config,
                modelTiers: { ...config.modelTiers, medium: e.target.value },
              }),
            })
          ),
          // Smart Tier
          React.createElement(
            "div",
            { className: "ts-tier-box", style: { borderLeftColor: "#bc8cff" } },
            React.createElement(
              "div",
              { className: "ts-tier-header" },
              React.createElement("span", { style: { color: "#bc8cff", fontWeight: "600", fontSize: "13px" } }, "Smart (Deep Reasoning / Architecture Audits)"),
              React.createElement(SearchableDropdown, {
                placeholder: "+ Search & add model...",
                value: "",
                style: { width: "240px" },
                options: harnessModels.map((m) => ({ id: m.id, label: m.displayName || m.id, sub: m.provider })),
                onSelect: (modelId) => addModelToTier("smart", modelId),
              })
            ),
            React.createElement("input", {
              className: "ts-input",
              placeholder: "e.g. deepseek-reasoner, claude-3-7-sonnet",
              value: config.modelTiers?.smart || "",
              onChange: (e) => setConfig({
                ...config,
                modelTiers: { ...config.modelTiers, smart: e.target.value },
              }),
            })
          )
        ),
        // Section: Tool Pruning Mode
        React.createElement(
          "div",
          { className: "ts-section" },
          React.createElement("div", { className: "ts-section-title" }, "3. Tool Pruning Mode"),
          React.createElement(
            "p",
            { className: "ts-desc", style: { marginBottom: "10px" } },
            "Control tool schema pruning intensity before prompt assembly:"
          ),
          React.createElement(
            "div",
            { className: "ts-row" },
            React.createElement("span", { className: "ts-label" }, "Pruning Mode:"),
            React.createElement(
              "select",
              {
                className: "ts-select",
                value: config.toolPruningMode || config.modules?.toolPruningMode || "normal",
                onChange: (e) => {
                  const val = e.target.value;
                  setConfig({
                    ...config,
                    toolPruningMode: val,
                    modules: {
                      ...(config.modules || {}),
                      toolPruningMode: val,
                      toolPruning: val !== "off",
                    },
                  });
                },
              },
              React.createElement("option", { value: "normal" }, "Normal (Intent-based pruning, keep core tools)"),
              React.createElement("option", { value: "extreme" }, "Extreme (Strict intent pruning, no core fallback)"),
              React.createElement("option", { value: "off" }, "Off (Do not prune tools)")
            )
          )
        ),
        React.createElement(
          "div",
          { className: "ts-section" },
          React.createElement("div", { className: "ts-section-title" }, "4. Pinned Tools & Fault Tolerance"),
          React.createElement(
            "div",
            { className: "ts-row" },
            React.createElement("span", { className: "ts-label" }, "Pinned Tools:"),
            React.createElement("input", {
              className: "ts-input",
              placeholder: "read, edit, write, bash",
              value: Array.isArray(config.pinnedTools) ? config.pinnedTools.join(", ") : (config.pinnedTools || ""),
              onChange: (e) => setConfig({
                ...config,
                pinnedTools: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
              }),
            })
          ),
          React.createElement(
            "div",
            { className: "ts-row" },
            React.createElement("label", { style: { display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" } },
              React.createElement("input", {
                type: "checkbox",
                checked: config.failOpen !== false,
                onChange: (e) => setConfig({ ...config, failOpen: e.target.checked }),
              }),
              "Fail open on triage error"
            )
          ),
          React.createElement(
            "div",
            { className: "ts-row" },
            React.createElement("label", { style: { display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" } },
              React.createElement("input", {
                type: "checkbox",
                checked: config.disableCheapThinking !== false,
                onChange: (e) => setConfig({ ...config, disableCheapThinking: e.target.checked }),
              }),
              "Disable thinking / reasoning for Cheap model tier"
            )
          ),
          // Section 5: Orchestrator
          React.createElement(
            "div",
            { className: "ts-section" },
            React.createElement("div", { className: "ts-section-title" }, "5. Orchestrator Mode (Planner / Executor)"),
            React.createElement(
              "p",
              { className: "ts-desc", style: { marginBottom: "10px" } },
              "One brain runs the conversation; cheap repetitive steps route to a worker model. Nothing is denied or aborted."
            ),
            React.createElement(
              "div",
              { className: "ts-row" },
              React.createElement(
                "label",
                { style: { display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" } },
                React.createElement("input", {
                  type: "checkbox",
                  checked: config.modules?.orchestrator === true,
                  onChange: (e) => setConfig({
                    ...config,
                    modules: { ...(config.modules || {}), orchestrator: e.target.checked },
                  }),
                }),
                "Enable orchestrator mode"
              )
            ),
            React.createElement(
              "div",
              { className: "ts-row" },
              React.createElement("span", { className: "ts-label" }, "Planner Model:"),
              React.createElement("input", {
                className: "ts-input",
                placeholder: "provider/model or bare model id (empty = current model)",
                value: config.orchestrator?.plannerModel || "",
                onChange: (e) => setConfig({
                  ...config,
                  orchestrator: { ...(config.orchestrator || {}), plannerModel: e.target.value },
                }),
              })
            ),
            React.createElement(
              "div",
              { className: "ts-row" },
              React.createElement("span", { className: "ts-label" }, "Executor Model:"),
              React.createElement("input", {
                className: "ts-input",
                placeholder: "provider/model or bare model id (empty = current model)",
                value: config.orchestrator?.executorModel || "",
                onChange: (e) => setConfig({
                  ...config,
                  orchestrator: { ...(config.orchestrator || {}), executorModel: e.target.value },
                }),
              })
            ),
            React.createElement(
              "div",
              { className: "ts-row" },
              React.createElement("span", { className: "ts-label" }, "Planner Effort:"),
              React.createElement(
                "select",
                {
                  className: "ts-select",
                  value: config.orchestrator?.plannerEffort || "",
                  onChange: (e) => setConfig({
                    ...config,
                    orchestrator: { ...(config.orchestrator || {}), plannerEffort: e.target.value },
                  }),
                },
                React.createElement("option", { value: "" }, "Default"),
                React.createElement("option", { value: "low" }, "Low"),
                React.createElement("option", { value: "medium" }, "Medium"),
                React.createElement("option", { value: "high" }, "High")
              )
            ),
            React.createElement(
              "div",
              { className: "ts-row" },
              React.createElement("span", { className: "ts-label" }, "Executor Effort:"),
              React.createElement(
                "select",
                {
                  className: "ts-select",
                  value: config.orchestrator?.executorEffort || "",
                  onChange: (e) => setConfig({
                    ...config,
                    orchestrator: { ...(config.orchestrator || {}), executorEffort: e.target.value },
                  }),
                },
                React.createElement("option", { value: "" }, "Default"),
                React.createElement("option", { value: "low" }, "Low"),
                React.createElement("option", { value: "medium" }, "Medium"),
                React.createElement("option", { value: "high" }, "High")
              )
            ),
            React.createElement(
              "div",
              { className: "ts-row" },
              React.createElement("span", { className: "ts-label" }, "Max Handoffs:"),
              React.createElement("input", {
                className: "ts-input",
                type: "number",
                min: 0,
                style: { width: "90px" },
                value: config.orchestrator?.workerStepCap ?? 3,
                onChange: (e) => setConfig({
                  ...config,
                  orchestrator: { ...(config.orchestrator || {}), workerStepCap: Number(e.target.value) },
                }),
              }),
              React.createElement("span", { className: "ts-hint" }, "Max consecutive worker steps before the brain re-takes control (0 = unlimited)")
            )
          )
        ),
        // Actions
        React.createElement(
          "div",
          { style: { display: "flex", gap: "10px", alignItems: "center", marginTop: "16px" } },
          React.createElement(
            "button",
            { className: "ts-button", onClick: handleTest, disabled: testing },
            testing ? "Testing..." : "Test Jev Connection"
          ),
          React.createElement(
            "button",
            { className: "ts-button ts-button-primary", onClick: handleSave },
            "Save Settings"
          )
        ),
        testStatus && React.createElement(
          "pre",
          {
            style: {
              marginTop: "12px",
              padding: "10px 14px",
              background: "rgba(0,0,0,0.45)",
              border: "1px solid var(--dsw-alias-border-subtle)",
              borderRadius: "6px",
              fontFamily: "var(--ds-font-family-code, monospace)",
              fontSize: "12px",
              color: "var(--dsw-alias-label-primary)",
              userSelect: "all",
              whiteSpace: "pre-wrap",
              wordBreak: "break-all",
              maxHeight: "180px",
              overflowY: "auto",
            },
          },
          testStatus
        )
      )
      );
    }

    function apply(ctx) {
      const slots = ctx.get("slots");
      if (!slots) return;

      ctx.effect(() => {
        // 1. Settings tab item
        const dispose1 = slots.inject("settings.plugin.item", () =>
          slots.register(
            { name: "settings.plugin.item", key: "tokenslash" },
            (slotProps) =>
              slotProps && slotProps.view === "summary"
                ? "TypeSafe Jev token trimming suite, subagent routing & output compaction"
                : React.createElement(TokenSlashView, null)
          )
        );

        // 2. Installed row configuration
        const dispose2 = slots.inject("plugins.row.config", () =>
          slots.register(
            { name: "plugins.row.config", key: "tokenslash" },
            (slotProps) =>
              slotProps && slotProps.view === "summary"
                ? "TypeSafe Jev token trimming suite, subagent routing & output compaction"
                : React.createElement(TokenSlashView, null)
          )
        );

        // 3. Top-level Settings section (settings.section) for DSH RC without Plugins section
        const dispose3 = slots.inject("settings.section", () =>
          slots.register(
            {
              name: "settings.section",
              id: "dsh-tokenslash",
              order: 60,
              label: "TokenSlash",
            },
            () => React.createElement(TokenSlashView, null)
          )
        );

        // 4. In-Chat Composer Pill (conversation.input.left)
        const dispose4 = slots.inject("conversation.input.left", () =>
          slots.register(
            { name: "conversation.input.left", id: "tokenslash-pill", order: 50 },
            () => React.createElement(TokenSlashComposerPill, null)
          )
        );

        // 4b. In-Chat Orchestrator Toggle (conversation.input.left), beside the pill.
        const dispose4b = slots.inject("conversation.input.left", () =>
          slots.register(
            { name: "conversation.input.left", id: "tokenslash-orchestrator-toggle", order: 51 },
            () => React.createElement(OrchestratorToggle, null)
          )
        );

        // 5. In-Chat Turn Tail (conversation.chat.turnTail)
        // Keep one registration for this slot to avoid competing handlers.
        const dispose5 = slots.inject("conversation.chat.turnTail", () =>
          slots.register(
            { name: "conversation.chat.turnTail", id: "tokenslash-turntail", select: () => true },
            (props) => React.createElement(
              React.Fragment,
              null,
              React.createElement(TokenSlashTurnTail, props),
              React.createElement(SubagentModelNotice, null),
              React.createElement(PlanCompleteChip, props)
            )
          )
        );

        return () => {
          if (typeof dispose1 === "function") dispose1();
          if (typeof dispose2 === "function") dispose2();
          if (typeof dispose3 === "function") dispose3();
          if (typeof dispose4 === "function") dispose4();
          if (typeof dispose4b === "function") dispose4b();
          if (typeof dispose5 === "function") dispose5();
        };
      });
    }

    exports.apply = apply;
    exports.inject = ["slots"];
    return module.exports;
  },
});
