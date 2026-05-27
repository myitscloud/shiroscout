// src/lib/tauri-commands.ts
//
// Typed wrappers around every Tauri invoke() call.
// Import these instead of calling invoke() directly —
// gives you full TypeScript types and a single place to update.
//
// Every simulation stub in the app swaps to one of these.

import { invoke } from "@tauri-apps/api/core";

// ─── Types (mirror Rust structs) ─────────────────────────────
export interface PsResult {
  stdout:      string;
  stderr:      string;
  exit_code:   number;
  success:     boolean;
  duration_ms: number;
  command:     string;
}

export interface NetworkInfo {
  hostname:     string;
  fqdn:         string;
  ipv4:         string;
  subnet:       string;
  gateway:      string;
  dns1:         string;
  dns2:         string;
  mac:          string;
  adapter:      string;
  ping_ms:      number;
  is_localhost: boolean;
}

export interface EnvironmentResult {
  online:      "checking" | "online" | "slow" | "offline";
  latency_ms:  number;
  env_type:    "checking" | "domain" | "workgroup" | "azure";
  domain_name: string;
  sccm:        "checking" | "running" | "stopped" | "missing";
  network:     NetworkInfo;
}

export interface FixRecord {
  id?:         number;
  machine:     string;
  issue:       string;
  event_ids:   string;
  command:     string;
  result:      string;
  level:       string;
  confidence:  number;
  source:      string;
  technician:  string;
  created_at:  string;
}

export interface LlmMessage {
  role:    "user" | "assistant" | "system";
  content: string;
}

export interface LlmRequest {
  messages:    LlmMessage[];
  max_tokens?: number;
  temperature?: number;
  system?:     string;
}

export interface LlmResponse {
  content:  string;
  model:    string;
  provider: string;
}

export interface ProviderConfig {
  id:        string;
  api_key:   string;
  base_url?: string;
  model:     string;
  enabled:   boolean;
}

// ─── PowerShell commands ──────────────────────────────────────

/**
 * Execute a PowerShell command.
 * @param cmd          - The PS command string
 * @param target       - Remote PC name (undefined = localhost)
 * @param timeout_secs - Timeout in seconds (default 60)
 */
export async function runPs(
  cmd:         string,
  target?:     string,
  timeoutSecs?: number,
): Promise<PsResult> {
  return invoke<PsResult>("run_ps", { cmd, target, timeoutSecs });
}

/** Get the local computer hostname. */
export async function getLocalHostname(): Promise<string> {
  return invoke<string>("get_local_hostname");
}

/** Ping a host. Returns latency in ms, 0 if unreachable. */
export async function pingHost(host: string): Promise<number> {
  return invoke<number>("ping_host", { host });
}

// ─── Environment detection ────────────────────────────────────

/** Run full environment detection (domain, SCCM, network). */
export async function detectEnvironment(
  target?:     string,
  isLocalhost?: boolean,
): Promise<EnvironmentResult> {
  return invoke<EnvironmentResult>("run_environment_detection", {
    target,
    isLocalhost: isLocalhost ?? true,
  });
}

// ─── Fix history ──────────────────────────────────────────────

/** Save a fix record to SQLite history. */
export async function saveFixRecord(record: Omit<FixRecord, "id" | "created_at">): Promise<number> {
  return invoke<number>("save_fix_record", {
    record: { ...record, created_at: new Date().toISOString() },
  });
}

/** Get all fix history. */
export async function getFixHistory(limit = 100): Promise<FixRecord[]> {
  return invoke<FixRecord[]>("get_fix_history", { limit });
}

/** Get fix history for a specific machine. */
export async function getMachineFixHistory(machine: string, limit = 50): Promise<FixRecord[]> {
  return invoke<FixRecord[]>("get_machine_fix_history", { machine, limit });
}

/** Get similar past fixes for AI context injection. */
export async function getSimilarFixContext(
  issueKeywords: string,
  eventIds:      number[],
  limit = 10,
): Promise<string> {
  return invoke<string>("get_similar_fix_context", { issueKeywords, eventIds, limit });
}

/** Clear all fix history. */
export async function clearFixHistory(): Promise<number> {
  return invoke<number>("clear_fix_history");
}

// ─── LLM commands ─────────────────────────────────────────────

/** Update the provider registry (called when Settings saved). */
export async function updateLlmProviders(
  configs:   ProviderConfig[],
  activeId:  string,
): Promise<void> {
  return invoke<void>("update_llm_providers", { configs, activeId });
}

/** Fetch available models for a provider. */
export async function getProviderModels(config: ProviderConfig): Promise<string[]> {
  return invoke<string[]>("get_provider_models", { config });
}

/** Send a prompt to the active LLM. */
export async function llmComplete(request: LlmRequest): Promise<LlmResponse> {
  return invoke<LlmResponse>("llm_complete", { request });
}

/** Analyze event logs with AI (includes past-fix context injection). */
export async function aiAnalyzeLogs(machine: string, logData: string): Promise<LlmResponse> {
  return invoke<LlmResponse>("ai_analyze_logs", { machine, logData });
}

// ─── API key management ───────────────────────────────────────

/** Save API key to OS keychain. */
export async function saveApiKey(providerId: string, apiKey: string): Promise<void> {
  return invoke<void>("save_api_key", { providerId, apiKey });
}

/** Load API key from OS keychain. */
export async function loadApiKey(providerId: string): Promise<string> {
  return invoke<string>("load_api_key", { providerId });
}

/** Delete API key from OS keychain. */
export async function deleteApiKey(providerId: string): Promise<void> {
  return invoke<void>("delete_api_key", { providerId });
}

// ─── App config (persisted to disk) ──────────────────────────

export interface AppConfig {
  aiProvider?:       string;
  aiModel?:          string;
  autoAnalyze?:      boolean;
  autoDetect?:       boolean;
  recheckOnChange?:  boolean;
  /** Seconds between heartbeat pings. Sent to Rust as u32. */
  pingInterval?:     number;
  /** Latency threshold in ms for yellow LED. Sent to Rust as u32. */
  latencyThreshold?: number;
  textPrimary?:      string;
  textSecondary?:    string;
  textMuted?:        string;
  smtpServer?:       string;
  smtpFrom?:         string;
  snowInstance?:     string;
}

/** Load app config from disk. Returns defaults if file doesn't exist yet. */
export async function loadConfig(): Promise<AppConfig> {
  return invoke<AppConfig>("load_config");
}

/**
 * Persist app config to app_data_dir/shiroscout/config.json.
 *
 * pingInterval and latencyThreshold are typed as `number` in TypeScript
 * but Rust expects `u32`. Values are clamped to [0, 4294967295] and
 * truncated to integers before being sent to avoid Rust deserialization
 * errors on out-of-range inputs.
 */
export async function saveConfig(config: AppConfig): Promise<void> {
  const safe: AppConfig = {
    ...config,
    pingInterval: config.pingInterval !== undefined
      ? Math.max(0, Math.min(Math.floor(config.pingInterval), 4_294_967_295))
      : undefined,
    latencyThreshold: config.latencyThreshold !== undefined
      ? Math.max(0, Math.min(Math.floor(config.latencyThreshold), 4_294_967_295))
      : undefined,
  };
  return invoke<void>("save_config", { config: safe });
}

// ─── Log export ───────────────────────────────────────────────

export interface LogEntry {
  timestamp: string;
  level:     string;
  source:    string;
  eventId?:  number;
  message:   string;
}

/** Export session/event logs to a file on disk. Returns the output path. */
export async function exportLogs(logs: LogEntry[], format: string, path: string): Promise<string> {
  return invoke<string>("export_logs", { logs, format, path });
}

// ─── Convenience: run a fix and auto-record it ────────────────

/**
 * Run a PowerShell fix command AND record it to history automatically.
 * Use this in fix buttons instead of calling runPs() directly.
 */
export async function runAndRecordFix(opts: {
  cmd:        string;
  issue:      string;
  machine:    string;
  level?:     string;
  confidence?: number;
  event_ids?: number[];
  source?:    string;
  target?:    string;
}): Promise<PsResult> {
  const result = await runPs(opts.cmd, opts.target);

  // Auto-record to SQLite history
  try {
    await saveFixRecord({
      machine:    opts.machine,
      issue:      opts.issue,
      event_ids:  (opts.event_ids ?? []).join(","),
      command:    opts.cmd,
      result:     result.success ? "Success" : `Error: ${result.stderr}`,
      level:      opts.level ?? "L1",
      confidence: opts.confidence ?? 0,
      source:     opts.source ?? "manual",
      technician: "current",
    });
  } catch (e) {
    console.warn("Failed to record fix to history:", e);
  }

  return result;
}
