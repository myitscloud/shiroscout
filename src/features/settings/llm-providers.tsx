/**
 * LLM Providers — Multi-provider AI configuration panel.
 * Replaces the old single-dropdown AI/LLM Provider card in Settings.
 * Supports 9 providers: 7 cloud + 2 local with autodetection, primary/failback toggles.
 */
import { useCallback, useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import {
  type DetectedLocalProvider,
  detectLocalLlms,
  type LlmConnectionTest,
  type LlmProviderEntry,
  loadLlmConfig,
  saveApiKey,
  saveLlmConfig,
  testLlmConnection,
} from "@/lib/tauri-commands";

// ─── Status helpers ───────────────────────────────────────────
type ConnStatus = "untested" | "testing" | "connected" | "error" | "slow";

function statusDot(status: ConnStatus): { color: string; label: string } {
  switch (status) {
    case "connected":
      return { color: ss.ledGreen, label: "Connected" };
    case "slow":
      return { color: ss.ledYellow, label: "Slow" };
    case "error":
      return { color: ss.badgeErr, label: "Error" };
    case "testing":
      return { color: ss.accentBlue, label: "Testing…" };
    default:
      return { color: ss.textMuted, label: "Untested" };
  }
}

// ─── Default provider catalog (mirrors Rust default_provider_catalog) ──
const DEFAULT_PROVIDERS: LlmProviderEntry[] = [
  {
    id: "anthropic",
    displayName: "Anthropic Claude",
    providerType: "anthropic",
    model: "claude-sonnet-4-5-20251022",
    baseUrl: "https://api.anthropic.com",
    enabled: false,
    apiKeySet: false,
    category: "cloud",
    isFallback: false,
    sortOrder: 0,
  },
  {
    id: "openai",
    displayName: "OpenAI",
    providerType: "openai-compat",
    model: "gpt-4o",
    baseUrl: "https://api.openai.com",
    enabled: false,
    apiKeySet: false,
    category: "cloud",
    isFallback: false,
    sortOrder: 1,
  },
  {
    id: "gemini",
    displayName: "Google Gemini",
    providerType: "gemini",
    model: "gemini-2.0-flash",
    baseUrl: "https://generativelanguage.googleapis.com",
    enabled: false,
    apiKeySet: false,
    category: "cloud",
    isFallback: false,
    sortOrder: 2,
  },
  {
    id: "deepseek",
    displayName: "DeepSeek",
    providerType: "openai-compat",
    model: "deepseek-chat",
    baseUrl: "https://api.deepseek.com",
    enabled: false,
    apiKeySet: false,
    category: "cloud",
    isFallback: false,
    sortOrder: 3,
  },
  {
    id: "mistral",
    displayName: "Mistral AI",
    providerType: "openai-compat",
    model: "mistral-large-latest",
    baseUrl: "https://api.mistral.ai",
    enabled: false,
    apiKeySet: false,
    category: "cloud",
    isFallback: false,
    sortOrder: 4,
  },
  {
    id: "groq",
    displayName: "Groq",
    providerType: "openai-compat",
    model: "llama-3.3-70b-versatile",
    baseUrl: "https://api.groq.com/openai",
    enabled: false,
    apiKeySet: false,
    category: "cloud",
    isFallback: false,
    sortOrder: 5,
  },
  {
    id: "openrouter",
    displayName: "OpenRouter",
    providerType: "openai-compat",
    model: "anthropic/claude-sonnet-4-5",
    baseUrl: "https://openrouter.ai/api",
    enabled: false,
    apiKeySet: false,
    category: "cloud",
    isFallback: false,
    sortOrder: 6,
  },
  {
    id: "ollama",
    displayName: "Ollama",
    providerType: "ollama",
    model: "qwen2.5-coder:3b",
    baseUrl: "http://127.0.0.1:11434",
    enabled: false,
    apiKeySet: false,
    category: "local",
    isFallback: false,
    sortOrder: 7,
  },
  {
    id: "lmstudio",
    displayName: "LM Studio",
    providerType: "openai-compat",
    model: "local-model",
    baseUrl: "http://127.0.0.1:1234",
    enabled: false,
    apiKeySet: false,
    category: "local",
    isFallback: false,
    sortOrder: 8,
  },
];

const PROVIDER_TIPS: Record<string, string> = {
  anthropic: "Best for structured log reasoning & PowerShell commands",
  openai: "Most familiar to enterprise IT shops",
  gemini: "1M token context — great for bulk event dumps. Free tier available",
  deepseek: "Best bang-for-buck — rivals models 10× its price",
  mistral: "EU-hosted, GDPR-friendly, strong value",
  groq: "300+ tokens/sec — fastest free API available",
  openrouter: "Routes to 11+ free models — one key, many providers",
  ollama:
    "Air-gap compliant, BYOM. Min: 12GB VRAM GPU + 32GB RAM. Rec: 24GB VRAM + 64GB RAM for 14B models.",
  lmstudio:
    "Air-gap compliant, BYOM. Min: 12GB VRAM GPU + 32GB RAM. Rec: 24GB VRAM + 64GB RAM for 14B models.",
};

// ─── Sub-components ───────────────────────────────────────────

function ProviderRow({
  entry,
  isPrimary,
  onSetPrimary,
  onToggleFallback,
  onToggleEnabled,
  onTestConnection,
  onSaveApiKey,
  onModelChange,
  apiKeyDraft,
  onApiKeyDraftChange,
  status,
  latencyMs,
}: {
  entry: LlmProviderEntry;
  isPrimary: boolean;
  onSetPrimary: () => void;
  onToggleFallback: () => void;
  onToggleEnabled: () => void;
  onTestConnection: () => void;
  onSaveApiKey: () => void;
  onModelChange: (v: string) => void;
  apiKeyDraft: string;
  onApiKeyDraftChange: (v: string) => void;
  status: ConnStatus;
  latencyMs?: number;
}) {
  const [showKeyInput, setShowKeyInput] = useState(false);
  const isLocal = entry.category === "local";
  const st = statusDot(status);

  return (
    <div
      style={{
        background: ss.bgSurface,
        border: isPrimary
          ? `1px solid ${ss.accentBlue}`
          : `1px solid ${ss.border}`,
        borderRadius: 8,
        padding: "10px 14px",
        marginBottom: 8,
        opacity: entry.enabled ? 1 : 0.5,
        transition: "all .2s",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 6,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            onClick={onSetPrimary}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              fontSize: 14,
              padding: 0,
              lineHeight: 1,
              color: isPrimary ? ss.accentBlue : ss.textMuted,
              transition: "color .15s",
            }}
            title={isPrimary ? "Current primary provider" : "Set as primary"}
          >
            {isPrimary ? "★" : "☆"}
          </button>
          <span
            style={{ fontSize: 12, fontWeight: 600, color: ss.textPrimary }}
          >
            {entry.displayName}
          </span>
          <span
            style={{
              fontSize: 9,
              padding: "1px 6px",
              borderRadius: 8,
              background: isLocal ? ss.badgeInfoBg : ss.badgePurpleBg,
              color: isLocal ? ss.badgeInfo : ss.badgePurple,
              fontFamily: ss.fontMono,
              fontWeight: 600,
            }}
          >
            {isLocal ? "LOCAL" : "CLOUD"}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {status === "testing" && (
            <svg
              fill="none"
              height="12"
              stroke={ss.accentBlue}
              strokeWidth="2.5"
              style={{ animation: "ss-spin .8s linear infinite" }}
              viewBox="0 0 24 24"
              width="12"
            >
              <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
          )}
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: st.color,
                flexShrink: 0,
              }}
            />
            <span
              style={{ fontSize: 10, color: st.color, fontFamily: ss.fontMono }}
            >
              {st.label}
              {latencyMs === undefined ? "" : ` (${latencyMs}ms)`}
            </span>
          </span>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          marginBottom: 6,
        }}
      >
        <span style={{ fontSize: 10, color: ss.textMuted, flexShrink: 0 }}>
          Model:
        </span>
        <input
          onChange={(e) => onModelChange(e.target.value)}
          placeholder={isLocal ? "e.g. qwen2.5-coder:3b" : "e.g. gpt-4o"}
          style={{
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 4,
            padding: "3px 8px",
            color: ss.textPrimary,
            fontSize: 10,
            fontFamily: ss.fontMono,
            outline: "none",
            flex: 1,
          }}
          value={entry.model || ""}
        />
        {isLocal && (
          <span style={{ fontSize: 9, color: ss.textMuted, flexShrink: 0 }}>
            {entry.baseUrl || ""}
          </span>
        )}
      </div>

      {!isLocal && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            marginBottom: 6,
          }}
        >
          {showKeyInput ? (
            <>
              <input
                onChange={(e) => onApiKeyDraftChange(e.target.value)}
                placeholder="sk-…"
                style={{
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 4,
                  padding: "3px 8px",
                  color: ss.textPrimary,
                  fontSize: 10,
                  fontFamily: ss.fontMono,
                  outline: "none",
                  width: 200,
                }}
                type="password"
                value={apiKeyDraft}
              />
              <button
                onClick={() => {
                  onSaveApiKey();
                  setShowKeyInput(false);
                }}
                style={{
                  fontSize: 10,
                  padding: "2px 8px",
                  borderRadius: 4,
                  background: ss.badgeOkBg,
                  border: "1px solid rgba(63,185,80,.35)",
                  color: ss.badgeOk,
                  cursor: "pointer",
                  fontFamily: ss.fontUI,
                }}
              >
                Save
              </button>
              <button
                onClick={() => setShowKeyInput(false)}
                style={{
                  fontSize: 10,
                  padding: "2px 6px",
                  borderRadius: 4,
                  background: "none",
                  border: "none",
                  color: ss.textMuted,
                  cursor: "pointer",
                  fontFamily: ss.fontUI,
                }}
              >
                ✕
              </button>
            </>
          ) : (
            <button
              onClick={() => setShowKeyInput(true)}
              style={{
                fontSize: 10,
                background: "none",
                border: "none",
                cursor: "pointer",
                color: entry.apiKeySet ? ss.ledGreen : ss.accentBlue,
                fontFamily: ss.fontUI,
                padding: 0,
              }}
            >
              {entry.apiKeySet ? "🔑 API Key saved" : "+ Set API Key"}
            </button>
          )}
        </div>
      )}

      <div
        style={{
          fontSize: 9,
          color: ss.textMuted,
          marginBottom: 6,
          fontStyle: "italic",
        }}
      >
        💡 {PROVIDER_TIPS[entry.id] || ""}
      </div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <button
          onClick={onTestConnection}
          style={actionBtnStyle(
            ss.accentBlueBg,
            ss.accentBlueBorder,
            ss.accentBlue
          )}
        >
          {status === "testing" ? "Testing…" : "Test Connection"}
        </button>
        <button
          onClick={onToggleFallback}
          style={actionBtnStyle(
            entry.isFallback ? ss.badgeOkBg : ss.bgRaised,
            entry.isFallback ? "rgba(63,185,80,.35)" : ss.border,
            entry.isFallback ? ss.badgeOk : ss.textMuted
          )}
        >
          {entry.isFallback ? "★ Fallback" : "☆ Fallback"}
        </button>
        <button
          onClick={onToggleEnabled}
          style={actionBtnStyle(
            entry.enabled ? ss.bgRaised : ss.badgeOkBg,
            entry.enabled ? ss.border : "rgba(63,185,80,.35)",
            entry.enabled ? ss.textMuted : ss.badgeOk
          )}
        >
          {entry.enabled ? "Disable" : "Enable"}
        </button>
      </div>
    </div>
  );
}

function actionBtnStyle(
  bg: string,
  border: string,
  color: string
): React.CSSProperties {
  return {
    fontSize: 10,
    padding: "3px 10px",
    borderRadius: 4,
    background: bg,
    border: `1px solid ${border}`,
    color,
    cursor: "pointer",
    fontFamily: ss.fontUI,
  };
}

// ─── Main LLM Providers Panel ─────────────────────────────────

export default function LlmProvidersPanel() {
  const { addLog } = useEnvironment();

  const [providers, setProviders] =
    useState<LlmProviderEntry[]>(DEFAULT_PROVIDERS);
  const [primaryId, setPrimaryId] = useState("");
  const [fallbackEnabled, setFallbackEnabled] = useState(false);
  const [fallbackTimeoutSecs, setFallbackTimeoutSecs] = useState(30);
  const [connStatus, setConnStatus] = useState<
    Record<string, { status: ConnStatus; latencyMs?: number }>
  >({});
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [autoDetecting, setAutoDetecting] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    loadLlmConfig()
      .then((cfg) => {
        if (cfg.providers?.length) {
          setProviders(cfg.providers);
        }
        if (cfg.primaryId) {
          setPrimaryId(cfg.primaryId);
        }
        setFallbackEnabled(cfg.fallbackEnabled ?? false);
        setFallbackTimeoutSecs(cfg.fallbackTimeoutSecs ?? 30);
      })
      .catch(() => {});
  }, []);

  // Once providers load, if no primary is set yet, auto-select first enabled
  useEffect(() => {
    if (!primaryId && providers.length > 0) {
      const firstEnabled = providers.find((p) => p.enabled);
      if (firstEnabled) {
        setPrimaryId(firstEnabled.id);
      }
    }
  }, [primaryId, providers]);

  // Auto-save whenever settings change (debounced 800ms)
  useEffect(() => {
    if (!dirty) {
      return;
    }
    const timer = setTimeout(async () => {
      try {
        await saveLlmConfig({
          providers: providers.map((p) => ({ ...p })),
          primaryId,
          fallbackEnabled,
          fallbackTimeoutSecs,
        });
        addLog("log-ok", "[SETTINGS] LLM provider config auto-saved");
      } catch (err) {
        addLog("log-err", `[ERR] Auto-save LLM config: ${String(err)}`);
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [
    providers,
    primaryId,
    fallbackEnabled,
    fallbackTimeoutSecs,
    dirty,
    addLog,
  ]);

  const markDirty = useCallback(() => {
    setDirty(true);
  }, []);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      await saveLlmConfig({
        providers: providers.map((p) => ({ ...p })),
        primaryId,
        fallbackEnabled,
        fallbackTimeoutSecs,
      });
      setSaved(true);
      setDirty(false);
      addLog("log-ok", "[SETTINGS] LLM provider config saved");
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      addLog("log-err", `[ERR] Save LLM config: ${String(err)}`);
    } finally {
      setSaving(false);
    }
  }, [providers, primaryId, fallbackEnabled, fallbackTimeoutSecs, addLog]);

  const handleTestConnection = useCallback(
    async (id: string) => {
      setConnStatus((p) => ({ ...p, [id]: { status: "testing" } }));
      try {
        const result: LlmConnectionTest = await testLlmConnection(id);
        setConnStatus((p) => ({
          ...p,
          [id]: {
            status: result.reachable
              ? result.latencyMs > 2000
                ? "slow"
                : "connected"
              : "error",
            latencyMs: result.latencyMs,
          },
        }));
      } catch (err) {
        setConnStatus((p) => ({ ...p, [id]: { status: "error" } }));
        addLog("log-err", `[ERR] Connection test for ${id}: ${String(err)}`);
      }
    },
    [addLog]
  );

  const handleAutodetect = useCallback(async () => {
    setAutoDetecting(true);
    try {
      const detected: DetectedLocalProvider[] = await detectLocalLlms();
      for (const d of detected) {
        setConnStatus((p) => ({
          ...p,
          [d.id]: {
            status: d.reachable ? "connected" : "error",
            latencyMs: undefined,
          },
        }));
        if (d.reachable && d.models.length > 0) {
          setProviders((p) =>
            p.map((pr) =>
              pr.id === d.id
                ? { ...pr, model: d.models[0], enabled: true, baseUrl: d.url }
                : pr
            )
          );
          markDirty();
        }
      }
    } catch (err) {
      addLog("log-err", `[ERR] Autodetect: ${String(err)}`);
    } finally {
      setAutoDetecting(false);
    }
  }, [addLog, markDirty]);

  const handleSetPrimary = useCallback(
    (id: string) => {
      setPrimaryId(id);
      setProviders((p) =>
        p.map((pr) => (pr.id === id ? { ...pr, enabled: true } : pr))
      );
      markDirty();
    },
    [markDirty]
  );
  const handleToggleFallback = useCallback(
    (id: string) => {
      setProviders((p) =>
        p.map((pr) => ({
          ...pr,
          isFallback: pr.id === id ? !pr.isFallback : pr.isFallback,
        }))
      );
      markDirty();
    },
    [markDirty]
  );
  const handleToggleEnabled = useCallback(
    (id: string) => {
      setProviders((p) =>
        p.map((pr) => (pr.id === id ? { ...pr, enabled: !pr.enabled } : pr))
      );
      markDirty();
    },
    [markDirty]
  );
  const handleModelChange = useCallback(
    (id: string, model: string) => {
      setProviders((p) =>
        p.map((pr) => (pr.id === id ? { ...pr, model } : pr))
      );
      markDirty();
    },
    [markDirty]
  );
  const handleSaveApiKey = useCallback(
    async (id: string) => {
      const key = keyDrafts[id];
      if (!key) {
        return;
      }
      try {
        await saveApiKey(id, key);
        setProviders((p) =>
          p.map((pr) => (pr.id === id ? { ...pr, apiKeySet: true } : pr))
        );
        setKeyDrafts((d) => ({ ...d, [id]: "" }));
        addLog("log-ok", `[SETTINGS] API key saved for ${id}`);
      } catch (err) {
        addLog("log-err", `[ERR] Save API key (${id}): ${String(err)}`);
      }
    },
    [keyDrafts, addLog]
  );

  const cloudProviders = providers.filter((p) => p.category === "cloud");
  const localProviders = providers.filter((p) => p.category === "local");
  const enabledCloud = cloudProviders.filter((p) => p.enabled);
  const enabledLocal = localProviders.filter((p) => p.enabled);
  const fallbackChain =
    [
      ...enabledCloud.map((p) =>
        p.id === primaryId ? `★ ${p.displayName}` : p.displayName
      ),
      ...(enabledLocal.length > 0 ? ["→"] : []),
      ...enabledLocal.map((p) => p.displayName),
    ].join(" → ") || "No providers enabled";

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          <svg
            fill="none"
            height="18"
            stroke={ss.badgePurple}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="18"
          >
            <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
            <circle cx="9" cy="10" fill={ss.badgePurple} r="1" />
            <circle cx="12" cy="10" fill={ss.badgePurple} r="1" />
            <circle cx="15" cy="10" fill={ss.badgePurple} r="1" />
          </svg>
          LLM Providers
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          Multi-provider AI with priority fallback for IT diagnostics
        </div>
      </div>

      {/* ☁ CLOUD */}
      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            fontSize: 10,
            fontWeight: 600,
            color: ss.textSecondary,
            textTransform: "uppercase",
            letterSpacing: ".06em",
            marginBottom: 8,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <span>☁</span> Cloud Providers
        </div>
        {cloudProviders
          .sort((a, b) =>
            a.id === primaryId
              ? -1
              : b.id === primaryId
                ? 1
                : a.sortOrder - b.sortOrder
          )
          .map((entry) => (
            <ProviderRow
              apiKeyDraft={keyDrafts[entry.id] || ""}
              entry={entry}
              isPrimary={entry.id === primaryId}
              key={entry.id}
              latencyMs={connStatus[entry.id]?.latencyMs}
              onApiKeyDraftChange={(v) =>
                setKeyDrafts((d) => ({ ...d, [entry.id]: v }))
              }
              onModelChange={(v) => handleModelChange(entry.id, v)}
              onSaveApiKey={() => handleSaveApiKey(entry.id)}
              onSetPrimary={() => handleSetPrimary(entry.id)}
              onTestConnection={() => handleTestConnection(entry.id)}
              onToggleEnabled={() => handleToggleEnabled(entry.id)}
              onToggleFallback={() => handleToggleFallback(entry.id)}
              status={connStatus[entry.id]?.status || "untested"}
            />
          ))}
      </div>

      {/* 🏠 LOCAL */}
      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            fontSize: 10,
            fontWeight: 600,
            color: ss.textSecondary,
            textTransform: "uppercase",
            letterSpacing: ".06em",
            marginBottom: 8,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <span>🏠</span> Local Providers (no API key required)
        </div>
        <button
          disabled={autoDetecting}
          onClick={handleAutodetect}
          style={{
            fontSize: 10,
            padding: "4px 12px",
            borderRadius: 4,
            marginBottom: 8,
            background: autoDetecting ? ss.bgActive : ss.accentBlueBg,
            border: `1px solid ${ss.accentBlueBorder}`,
            color: ss.accentBlue,
            cursor: autoDetecting ? "wait" : "pointer",
            fontFamily: ss.fontUI,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          {autoDetecting ? (
            <svg
              fill="none"
              height="10"
              stroke="currentColor"
              strokeWidth="2.5"
              style={{ animation: "ss-spin .8s linear infinite" }}
              viewBox="0 0 24 24"
              width="10"
            >
              <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
          ) : (
            <svg
              fill="none"
              height="10"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="10"
            >
              <circle cx="11" cy="11" r="8" />
              <polyline points="21 21 16.65 16.65" />
            </svg>
          )}
          {autoDetecting ? "Detecting…" : "🔄 Autodetect Local Instances"}
        </button>
        {localProviders.map((entry) => (
          <ProviderRow
            apiKeyDraft=""
            entry={entry}
            isPrimary={entry.id === primaryId}
            key={entry.id}
            latencyMs={connStatus[entry.id]?.latencyMs}
            onApiKeyDraftChange={() => {}}
            onModelChange={(v) => handleModelChange(entry.id, v)}
            onSaveApiKey={() => {}}
            onSetPrimary={() => handleSetPrimary(entry.id)}
            onTestConnection={() => handleTestConnection(entry.id)}
            onToggleEnabled={() => handleToggleEnabled(entry.id)}
            onToggleFallback={() => handleToggleFallback(entry.id)}
            status={connStatus[entry.id]?.status || "untested"}
          />
        ))}
      </div>

      {/* ⚙ FALLBACK */}
      <div
        style={{
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          padding: "12px 14px",
          marginBottom: 14,
        }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: ss.textPrimary,
            marginBottom: 8,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <span>⚙</span> Fallback Configuration
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 8,
          }}
        >
          <span style={{ fontSize: 11, color: ss.textSecondary }}>
            Enable automatic provider fallback
          </span>
          <button
            onClick={() => {
              setFallbackEnabled((v) => !v);
              markDirty();
            }}
            style={{
              width: 36,
              height: 20,
              borderRadius: 10,
              background: fallbackEnabled ? ss.ledGreen : ss.bgActive,
              border: "none",
              cursor: "pointer",
              position: "relative",
              transition: "background .2s",
            }}
          >
            <div
              style={{
                position: "absolute",
                top: 2,
                left: fallbackEnabled ? 18 : 2,
                width: 16,
                height: 16,
                borderRadius: "50%",
                background: "white",
                transition: "left .2s",
                boxShadow: "0 1px 3px rgba(0,0,0,.3)",
              }}
            />
          </button>
        </div>
        <div
          style={{
            fontSize: 10,
            color: ss.textMuted,
            marginBottom: 6,
            fontFamily: ss.fontMono,
          }}
        >
          Fallback chain: {fallbackChain}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 10, color: ss.textSecondary }}>
            Timeout:
          </span>
          <input
            max={120}
            min={5}
            onChange={(e) => {
              setFallbackTimeoutSecs(Number(e.target.value));
              markDirty();
            }}
            style={{
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              borderRadius: 4,
              padding: "3px 8px",
              color: ss.textPrimary,
              fontSize: 10,
              fontFamily: ss.fontMono,
              outline: "none",
              width: 50,
            }}
            type="number"
            value={fallbackTimeoutSecs}
          />
          <span style={{ fontSize: 10, color: ss.textMuted }}>
            seconds per provider
          </span>
        </div>
      </div>

      <button
        disabled={saving}
        onClick={handleSave}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 5,
          padding: "7px 16px",
          borderRadius: 6,
          background: saved
            ? ss.badgeOkBg
            : dirty
              ? "#fff3cd"
              : ss.accentBlueBg,
          border: `1px solid ${saved ? "rgba(63,185,80,.35)" : dirty ? "#ffc107" : ss.accentBlueBorder}`,
          color: saved ? ss.badgeOk : dirty ? "#856404" : ss.accentBlue,
          fontSize: 11,
          cursor: saving ? "wait" : "pointer",
          fontFamily: ss.fontUI,
          fontWeight: dirty ? 600 : 400,
          transition: "all .2s",
          animation: dirty ? "ss-pulse-warn 1.5s ease-in-out infinite" : "none",
        }}
      >
        {saved ? (
          <>
            <svg
              fill="none"
              height="11"
              stroke="currentColor"
              strokeWidth="2.5"
              viewBox="0 0 24 24"
              width="11"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
            Saved!
          </>
        ) : saving ? (
          "Saving…"
        ) : dirty ? (
          "⚠ Save Changes"
        ) : (
          "Save All Providers"
        )}
      </button>
    </div>
  );
}
