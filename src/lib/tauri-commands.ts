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
  command: string;
  duration_ms: number;
  exit_code: number;
  stderr: string;
  stdout: string;
  success: boolean;
}

export interface NetworkInfo {
  adapter: string;
  dns1: string;
  dns2: string;
  fqdn: string;
  gateway: string;
  hostname: string;
  ipv4: string;
  is_localhost: boolean;
  mac: string;
  ping_ms: number;
  subnet: string;
}

export interface EnvironmentResult {
  domain_name: string;
  env_type: "checking" | "domain" | "workgroup" | "azure";
  latency_ms: number;
  network: NetworkInfo;
  online: "checking" | "online" | "slow" | "offline";
  sccm: "checking" | "running" | "stopped" | "missing";
}

export interface FixRecord {
  command: string;
  confidence: number;
  created_at: string;
  event_ids: string;
  id?: number;
  issue: string;
  level: string;
  machine: string;
  result: string;
  source: string;
  technician: string;
}

export interface LlmMessage {
  content: string;
  role: "user" | "assistant" | "system";
}

export interface LlmRequest {
  max_tokens?: number;
  messages: LlmMessage[];
  system?: string;
  temperature?: number;
}

export interface LlmResponse {
  content: string;
  model: string;
  provider: string;
}

export interface ProviderConfig {
  api_key: string;
  base_url?: string;
  enabled: boolean;
  id: string;
  model: string;
}

// ─── Multi-provider LLM types ─────────────────────────────────

/** A single LLM provider entry — mirrors Rust `LlmProviderEntry`. */
export interface LlmProviderEntry {
  /** Unique provider ID: "anthropic", "openai", "gemini", "deepseek", "mistral", "groq", "openrouter", "ollama", "lmstudio" */
  id: string;
  /** Human-readable display name: "Anthropic Claude", "OpenAI" */
  displayName: string;
  /** API shape: "anthropic" | "openai-compat" | "gemini" | "ollama" */
  providerType: string;
  /** Currently selected model name */
  model?: string;
  /** Override base URL */
  baseUrl?: string;
  /** Whether the provider is enabled and eligible for fallback */
  enabled: boolean;
  /** True if this provider has an API key stored in the OS keyring */
  apiKeySet: boolean;
  /** Category grouping: "cloud" or "local" */
  category: string;
  /** Whether this provider is the user's designated fallback */
  isFallback: boolean;
  /** Display order hint (lower = higher in the list) */
  sortOrder: number;
}

/** Result from autodetecting a local LLM server via network probing. */
export interface DetectedLocalProvider {
  id: string;
  name: string;
  url: string;
  reachable: boolean;
  models: string[];
}

/** Connection test result for a single provider. */
export interface LlmConnectionTest {
  providerId: string;
  reachable: boolean;
  latencyMs: number;
  error?: string;
  models?: string[];
}

// ─── PowerShell commands ──────────────────────────────────────

/**
 * Execute a PowerShell command.
 * @param cmd          - The PS command string
 * @param target       - Remote PC name (undefined = localhost)
 * @param timeout_secs - Timeout in seconds (default 60)
 */
export async function runPs(
  cmd: string,
  target?: string,
  timeoutSecs?: number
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

/**
 * Check whether PowerShell 7+ (pwsh) is available on the host.
 * Returns true when PSVersion.Major >= 7, false otherwise.
 */
export async function checkPs7(): Promise<boolean> {
  return invoke<boolean>("check_ps7");
}

// ─── Environment detection ────────────────────────────────────

/** Run full environment detection (domain, SCCM, network). */
export async function detectEnvironment(
  target?: string,
  isLocalhost?: boolean
): Promise<EnvironmentResult> {
  return invoke<EnvironmentResult>("run_environment_detection", {
    target,
    isLocalhost: isLocalhost ?? true,
  });
}

// ─── Fix history ──────────────────────────────────────────────

/** Save a fix record to SQLite history. */
export async function saveFixRecord(
  record: Omit<FixRecord, "id" | "created_at">
): Promise<number> {
  return invoke<number>("save_fix_record", {
    record: { ...record, created_at: new Date().toISOString() },
  });
}

/** Get all fix history. */
export async function getFixHistory(limit = 100): Promise<FixRecord[]> {
  return invoke<FixRecord[]>("get_fix_history", { limit });
}

/** Get fix history for a specific machine. */
export async function getMachineFixHistory(
  machine: string,
  limit = 50
): Promise<FixRecord[]> {
  return invoke<FixRecord[]>("get_machine_fix_history", { machine, limit });
}

/** Get similar past fixes for AI context injection. */
export async function getSimilarFixContext(
  issueKeywords: string,
  eventIds: number[],
  limit = 10
): Promise<string> {
  return invoke<string>("get_similar_fix_context", {
    issueKeywords,
    eventIds,
    limit,
  });
}

/** Clear all fix history. */
export async function clearFixHistory(): Promise<number> {
  return invoke<number>("clear_fix_history");
}

// ─── LLM / AI commands ────────────────────────────────────────

/** Send a single-turn chat message to the LLM. */
export async function aiChat(
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  return invoke<string>("ai_chat", { systemPrompt, userMessage });
}

export interface AiAnalysisResult {
  escalate: boolean;
  severity: "low" | "medium" | "high" | "critical";
  suggested_fixes: string[];
  summary: string;
}

/**
 * Analyze a Windows PC session with AI.
 * Rust fn: ai_analyze_session(computer_name, os_version, events) -> serde_json::Value
 */
export async function aiAnalyzeSession(
  computerName: string,
  osVersion: string,
  events: string[]
): Promise<AiAnalysisResult> {
  return invoke<AiAnalysisResult>("ai_analyze_session", {
    computerName,
    osVersion,
    events,
  });
}

/** Check whether an OpenRouter API key is stored in the keyring. */
export async function getApiKeyStatus(): Promise<boolean> {
  return invoke<boolean>("get_api_key_status");
}

/**
 * Test SMTP connectivity by sending an email.
 * Rust fn: test_smtp_connection(...) -> "OK" | error
 */
export type SmtpEncryption = "none" | "starttls" | "ssl_tls";

export async function testSmtpConnection(
  server: string,
  port: number,
  fromAddr: string,
  toAddr: string,
  encryption: SmtpEncryption,
  username?: string,
  password?: string,
  subject?: string,
  body?: string
): Promise<string> {
  return invoke<string>("test_smtp_connection", {
    server,
    port,
    fromAddr,
    toAddr,
    encryption,
    username: username ?? null,
    password: password ?? null,
    subject: subject ?? null,
    body: body ?? null,
  });
}

// ─── Windows Update ───────────────────────────────────────────

export interface WuStatus {
  Error?: string;
  LastChecked: string;
  LastInstalled: string | null;
  PendingCount: number;
  RebootRequired: boolean;
}

/** Get Windows Update status via COM (Microsoft.Update.Session). */
export async function getWuStatus(): Promise<WuStatus> {
  return invoke<WuStatus>("get_wu_status");
}

/** Check pending reboot via registry keys. */
export async function getPendingReboot(): Promise<boolean> {
  return invoke<boolean>("get_pending_reboot");
}

// ─── Remote Tools ─────────────────────────────────────────────

/** Launch mstsc.exe with a blank RDP window (hostname empty = tech types target manually). */
export async function launchRdp(hostname?: string): Promise<string> {
  return invoke<string>("launch_rdp", { hostname: hostname ?? "" });
}

/** Send Wake-on-LAN magic packet to a MAC address. */
export async function sendWol(macAddress: string): Promise<string> {
  return invoke<string>("send_wol", { macAddress });
}

export interface PortResult {
  Latency: number;
  Open: boolean;
  Port: number;
}

/** Test TCP connectivity to a list of ports on a host. */
export async function testPortConnectivity(
  hostname: string,
  ports: number[]
): Promise<PortResult[]> {
  return invoke<PortResult[]>("test_port_connectivity", { hostname, ports });
}

// ─── Dashboard Stats ───────────────────────────────────────

export interface DashboardStats {
  totalRAM: number;
  usedRAM: number;
  diskTotalGB: number;
  diskUsedGB: number;
  uptimeDays: number;
  uptimeHours: number;
  lastBoot: string;
  osCaption: string;
  loggedUser: string;
  lastLogon: string;
  ipAddress: string;
  serialNum: string;
  manufacturer: string;
  model: string;
  biosVer: string;
  biosDate: string;
}

export interface DashboardIssue {
  label: string;
  badge: string;
  variant: string;
}

export async function getDashboardStats(): Promise<DashboardStats> {
  return invoke<DashboardStats>("get_dashboard_stats");
}

export async function getDashboardIssues(): Promise<DashboardIssue[]> {
  return invoke<DashboardIssue[]>("get_dashboard_issues");
}

// ─── Disk ─────────────────────────────────────────────────────

export interface DriveInfo {
  letter: string;
  label: string;
  type: string;
  totalGB: number;
  usedGB: number;
  filesystem: string;
  health: string;
}

/** Get logical drive info with media type detection. */
export async function getDrives(): Promise<DriveInfo[]> {
  return invoke<DriveInfo[]>("get_drives");
}

/** Get SMART data from first physical disk. */
export async function getSmartData(): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("get_smart_data");
}

export interface DiskPartition {
  DriveLetter: string;
  IsBoot: boolean;
  IsHidden: boolean;
  IsSystem: boolean;
  SizeGB: number;
  Type: string;
}

/** Get disk partition table. */
export async function getDiskPartitions(): Promise<DiskPartition[]> {
  return invoke<DiskPartition[]>("get_disk_partitions");
}

export interface BitlockerVolume {
  EncryptionMethod: string;
  EncryptionPercentage: number;
  MountPoint: string;
  ProtectionStatus: number;
}

/** Get BitLocker encryption status for all volumes. */
export async function getBitlockerStatus(): Promise<BitlockerVolume[]> {
  return invoke<BitlockerVolume[]>("get_bitlocker_status");
}

// ─── Processes ──────────────────────────────────────────────

export interface ProcessInfo {
  pid: number;
  name: string;
  cpu: number;
  ramMB: number;
  status: string;
  user: string;
  path: string;
}

export async function getProcesses(): Promise<ProcessInfo[]> {
  return invoke<ProcessInfo[]>("get_processes");
}

export async function killProcess(pid: number): Promise<void> {
  return invoke<void>("kill_process", { pid });
}

// ─── Services ───────────────────────────────────────────────

export interface ServiceInfo {
  name: string;
  display: string;
  status: string;
  startup: string;
}

export async function getServices(): Promise<ServiceInfo[]> {
  return invoke<ServiceInfo[]>("get_services");
}

export async function startService(name: string): Promise<void> {
  return invoke<void>("start_service", { name });
}

export async function stopService(name: string): Promise<void> {
  return invoke<void>("stop_service", { name });
}

export async function restartService(name: string): Promise<void> {
  return invoke<void>("restart_service", { name });
}

// ─── Network ──────────────────────────────────────────────────

export interface AdapterInfo {
  name: string;
  status: string;
  ipv4: string;
  subnet: string;
  gateway: string;
  dns: string;
  mac: string;
  speed: string;
}

export async function getNetworkAdapters(): Promise<AdapterInfo[]> {
  return invoke<AdapterInfo[]>("get_network_adapters");
}

// ─── Event Viewer ────────────────────────────────────────────

export interface EventLogEntry {
  id: number;
  eventId: number;
  level: string;
  source: string;
  provider: string;
  message: string;
  time: string;
}

export async function getEvents(): Promise<EventLogEntry[]> {
  return invoke<EventLogEntry[]>("get_events");
}

// ─── System Info ─────────────────────────────────────────────

/** Get full system info (OS, hardware, BIOS, CPU, GPU). */
export async function getSystemInfo(): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("get_system_info");
}

// ─── Security Logs ───────────────────────────────────────────

export async function getSecurityLogs(): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("get_security_logs");
}

// ─── Software ─────────────────────────────────────────────────

export interface InstalledSoftware {
  name: string;
  publisher: string;
  version: string;
  install_date: string;
  size_mb: number;
}

export async function getInstalledSoftware(): Promise<InstalledSoftware[]> {
  return invoke<InstalledSoftware[]>("get_installed_software");
}

// ─── Group Policy ─────────────────────────────────────────────

export interface GpoResult {
  name: string;
  applied: boolean;
  details: string;
}

export async function getGroupPolicyResults(): Promise<GpoResult[]> {
  return invoke<GpoResult[]>("get_group_policy_results");
}

export async function runGpupdate(): Promise<string> {
  return invoke<string>("run_gpupdate");
}

// ─── Windows Update ───────────────────────────────────────────

export interface WindowsUpdateInfo {
  title: string;
  kb: string;
  installed: boolean;
  date: string;
  category: string;
}

export async function getUpdateHistory(): Promise<WindowsUpdateInfo[]> {
  return invoke<WindowsUpdateInfo[]>("get_update_history");
}

// ─── App Diagnostics ─────────────────────────────────────────

export async function runAppDiagPs(): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("run_app_diag_ps");
}

export async function collectDiagnosticEvents(): Promise<string[]> {
  return invoke<string[]>("collect_diagnostic_events");
}

// ─── Quick Fixes ─────────────────────────────────────────────

/** Execute a named system fix by fix_id. */
export async function executeFix(fixId: string): Promise<string> {
  return invoke<string>("execute_fix", { fixId });
}

// ─── Local user management ────────────────────────────────────

export interface LocalUserRecord {
  username: string;
  full_name: string;
  enabled: boolean;
  password_locked: boolean;
  last_logon: string | null;
  password_age: number;
  is_admin: boolean;
  groups: string[];
  description: string;
}

/** List all local Windows user accounts with admin-group membership. */
export async function getLocalUsers(): Promise<LocalUserRecord[]> {
  return invoke<LocalUserRecord[]>("get_local_users");
}

/** Disable a local user account. */
export async function disableLocalUser(username: string): Promise<void> {
  return invoke<void>("disable_local_user", { username });
}

/** Enable a local user account. */
export async function enableLocalUser(username: string): Promise<void> {
  return invoke<void>("enable_local_user", { username });
}

/** Reset a local user's password. Optionally force change on next logon. */
export async function resetLocalUserPassword(
  username: string,
  newPassword: string,
  mustChange = false
): Promise<void> {
  return invoke<void>("reset_local_user_password", {
    username,
    newPassword,
    mustChange,
  });
}

// ─── API key management ───────────────────────────────────────

/** Save API key to OS keychain. */
export async function saveApiKey(
  providerId: string,
  apiKey: string
): Promise<void> {
  return invoke<void>("save_api_key", { providerId, apiKey });
}

/**
 * SECURITY: load_api_key is intentionally not exposed to the renderer.
 * Use apiKeyExists() / getApiKeyStatus() to check presence. Never extract the
 * secret to the frontend — let backend commands (ai_chat, test_smtp_connection)
 * consume the key server-side via the keychain directly.
 */

/** Delete API key from OS keychain. */
export async function deleteApiKey(providerId: string): Promise<void> {
  return invoke<void>("delete_api_key", { providerId });
}

// ─── Health check (embedded script, Tier 1.2) ───────────────

/**
 * Run the embedded health-check.ps1 script and return its JSON output.
 * The script is compiled into the binary — no file on disk to tamper with.
 * Returns a JSON array of check objects with Category, Label, Pass, Value, Detail.
 */
export async function runHealthCheck(): Promise<string> {
  return invoke<string>("run_health_check");
}

// ─── Environment attestation (Tier 2.1) ─────────────────────

export interface AttestResult {
  authorized: boolean;
  fingerprint: string;
  reason: string;
}

/**
 * Run environment attestation — verifies the app is running on an authorized machine.
 * Uses motherboard UUID + SHA-256 hash stored via DPAPI (Windows Data Protection API).
 * First run auto-enrolls the machine. Returns AttestResult with authorization status.
 */
export async function runAttestation(): Promise<AttestResult> {
  return invoke<AttestResult>("run_attestation");
}

/**
 * Return the cached attestation status (set at startup or by runAttestation).
 * Does not re-run attestation — use runAttestation for that.
 */
export async function getAttestationStatus(): Promise<AttestResult> {
  return invoke<AttestResult>("get_attestation_status");
}

// ─── SMTP password keyring management (#99) ──────────────────

/**
 * Store the SMTP password in the OS keyring.
 * Replaces the old plaintext storage in config.json.
 */
export async function saveSmtpPassword(password: string): Promise<void> {
  return invoke<void>("save_smtp_password", { password });
}

/**
 * Delete the SMTP password from the OS keyring.
 */
export async function deleteSmtpPassword(): Promise<void> {
  return invoke<void>("delete_smtp_password");
}

/**
 * Check whether an SMTP password is saved in the OS keyring.
 * Used by the frontend to show "password saved" indicator.
 */
export async function smtpPasswordExists(): Promise<boolean> {
  return invoke<boolean>("smtp_password_exists");
}

// ─── App config (persisted to disk) ──────────────────────────

export interface AppConfig {
  aiModel?: string;
  aiProvider?: string;
  autoAnalyze?: boolean;
  autoDetect?: boolean;
  /** Latency threshold in ms for yellow LED. Sent to Rust as u32. */
  latencyThreshold?: number;
  /** Seconds between heartbeat pings. Sent to Rust as u32. */
  pingInterval?: number;
  recheckOnChange?: boolean;
  /** SMTP server hostname (e.g. smtp.gmail.com). */
  smtpServer?: string;
  /** SMTP sender "From" address. */
  smtpFrom?: string;
  /** SMTP port (465 for implicit TLS, 587 for STARTTLS). */
  smtpPort?: number;
  /** SMTP auth username (usually the full email address for Gmail/Outlook). */
  smtpUsername?: string;
  /** SMTP auth password or app-specific password. */
  smtpPassword?: string;
  /** true = implicit TLS on port 465, false = STARTTLS on port 587. */
  smtpUseTls?: boolean;
  /** Provider hint for the UI: "gmail" | "outlook" | "office365" | "custom". */
  smtpProvider?: string;
  /** Default test-email recipient / ticket destination address. */
  smtpToAddr?: string;
  snowInstance?: string;
  textMuted?: string;
  textPrimary?: string;
  textSecondary?: string;
}
/** Load app config from disk. Returns defaults if file doesn't exist yet. */
export async function loadConfig(): Promise<AppConfig> {
  return invoke<AppConfig>("load_config");
}

/**
 * Clamp a number to the u32 range [0, 4294967295].
 * Returns undefined if the input is undefined or non-finite (NaN, Infinity).
 */
function clampU32(v: number | undefined): number | undefined {
  if (v === undefined || !Number.isFinite(v)) {
    return undefined;
  }
  return Math.max(0, Math.min(Math.floor(v), 4_294_967_295));
}

/**
 * Persist app config to app_data_dir/shiroscout/config.json.
 */
export async function saveConfig(config: AppConfig): Promise<void> {
  const safe: AppConfig = {
    ...config,
    pingInterval: clampU32(config.pingInterval),
    latencyThreshold: clampU32(config.latencyThreshold),
  };
  return invoke<void>("save_config", { config: safe });
}

// ─── Multi-provider LLM commands ──────────────────────────────

/**
 * Autodetect local LLM servers (Ollama, LM Studio) via network probing.
 * Probes known local ports with 300ms timeout. Returns list of reachable servers.
 */
export async function detectLocalLlms(): Promise<DetectedLocalProvider[]> {
  return invoke<DetectedLocalProvider[]>("detect_local_llms");
}

/**
 * Test connection to a specific LLM provider.
 * Pings the provider's API endpoint and returns reachability + latency.
 * For local providers, checks the base URL directly.
 * For cloud providers, tests with the stored API key (key loaded serverside).
 */
export async function testLlmConnection(
  providerId: string
): Promise<LlmConnectionTest> {
  return invoke<LlmConnectionTest>("test_llm_connection", { providerId });
}

/**
 * Fetch available models from a supported provider's API.
 * - Ollama: GET /api/tags
 * - OpenAI-compat: GET /v1/models
 * - Anthropic/Gemini: returns hardcoded known model list
 */
export async function listProviderModels(
  providerId: string
): Promise<string[]> {
  return invoke<string[]>("list_provider_models", { providerId });
}

/**
 * Save the full multi-provider LLM config.
 * Includes all provider entries, primary ID, and fallback settings.
 */
export async function saveLlmConfig(config: {
  providers: LlmProviderEntry[];
  primaryId: string;
  fallbackEnabled: boolean;
  fallbackTimeoutSecs: number;
}): Promise<void> {
  return invoke<void>("save_llm_config", { config });
}

/**
 * Load just the LLM provider subset of the app config.
 * Used by the LLM Providers settings panel.
 */
export async function loadLlmConfig(): Promise<{
  providers: LlmProviderEntry[];
  primaryId: string;
  fallbackEnabled: boolean;
  fallbackTimeoutSecs: number;
}> {
  return invoke<{
    providers: LlmProviderEntry[];
    primaryId: string;
    fallbackEnabled: boolean;
    fallbackTimeoutSecs: number;
  }>("load_llm_config");
}

// ─── Log export ───────────────────────────────────────────────

export interface LogEntry {
  eventId?: number;
  level: string;
  message: string;
  source: string;
  timestamp: string;
}

/** Export session/event logs to a file on disk. Returns the output path. */
export async function exportLogs(
  logs: LogEntry[],
  format: string,
  path: string
): Promise<string> {
  return invoke<string>("export_logs", { logs, format, path });
}

// ─── Convenience: run a fix and auto-record it ────────────────

/**
 * Run a PowerShell fix command AND record it to history automatically.
 * Use this in fix buttons instead of calling runPs() directly.
 */
export async function runAndRecordFix(opts: {
  cmd: string;
  issue: string;
  machine: string;
  level?: string;
  confidence?: number;
  event_ids?: number[];
  source?: string;
  target?: string;
}): Promise<PsResult> {
  const result = await runPs(opts.cmd, opts.target);

  // Auto-record to SQLite history
  try {
    await saveFixRecord({
      machine: opts.machine,
      issue: opts.issue,
      event_ids: (opts.event_ids ?? []).join(","),
      command: opts.cmd,
      result: result.success ? "Success" : `Error: ${result.stderr}`,
      level: opts.level ?? "L1",
      confidence: opts.confidence ?? 0,
      source: opts.source ?? "manual",
      technician: "current",
    });
  } catch (e) {
    console.warn("Failed to record fix to history:", e);
  }

  return result;
}