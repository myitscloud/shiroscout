// src/lib/tauri-commands.ts
//
// Typed wrappers around every Tauri invoke() call.
// Import these instead of calling invoke() directly.

import { invoke } from "@tauri-apps/api/core";

// ─── Types (mirror Rust structs) ─────────────────────────────
export interface PsResult {
  command: string;
  duration_ms: number;
  exit_code: number;
  pid: number | null;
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

export interface LlmProviderEntry {
  apiKeySet: boolean;
  baseUrl?: string;
  category: string;
  displayName: string;
  enabled: boolean;
  id: string;
  isFallback: boolean;
  model?: string;
  providerType: string;
  sortOrder: number;
}

export interface DetectedLocalProvider {
  id: string;
  models: string[];
  name: string;
  reachable: boolean;
  url: string;
}
export interface LlmConnectionTest {
  error?: string;
  latencyMs: number;
  models?: string[];
  providerId: string;
  reachable: boolean;
}

// ─── PowerShell commands ──────────────────────────────────────

export async function runPs(
  cmd: string,
  target?: string,
  timeoutSecs?: number
): Promise<PsResult> {
  return invoke<PsResult>("run_ps", { cmd, target, timeoutSecs });
}

export async function getLocalHostname(): Promise<string> {
  return invoke<string>("get_local_hostname");
}
export async function pingHost(host: string): Promise<number> {
  return invoke<number>("ping_host", { host });
}
export async function checkPs7(): Promise<boolean> {
  return invoke<boolean>("check_ps7");
}

export async function detectEnvironment(
  target?: string,
  isLocalhost?: boolean
): Promise<EnvironmentResult> {
  return invoke<EnvironmentResult>("run_environment_detection", {
    target,
    isLocalhost: isLocalhost ?? true,
  });
}

export async function saveFixRecord(
  record: Omit<FixRecord, "id" | "created_at">
): Promise<number> {
  return invoke<number>("save_fix_record", {
    record: { ...record, created_at: new Date().toISOString() },
  });
}
export async function getFixHistory(limit = 100): Promise<FixRecord[]> {
  return invoke<FixRecord[]>("get_fix_history", { limit });
}
export async function getMachineFixHistory(
  machine: string,
  limit = 50
): Promise<FixRecord[]> {
  return invoke<FixRecord[]>("get_machine_fix_history", { machine, limit });
}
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
export async function clearFixHistory(): Promise<number> {
  return invoke<number>("clear_fix_history");
}

export async function aiChat(
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  return invoke<string>("ai_chat", { systemPrompt, userMessage });
}
export async function aiAnalyzeSession(
  computerName: string,
  osVersion: string,
  events: string[]
): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("ai_analyze_session", {
    computerName,
    osVersion,
    events,
  });
}
export async function getApiKeyStatus(): Promise<boolean> {
  return invoke<boolean>("get_api_key_status");
}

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

export interface WuStatus {
  Error?: string;
  LastChecked: string;
  LastInstalled: string | null;
  PendingCount: number;
  RebootRequired: boolean;
}
export async function getWuStatus(): Promise<WuStatus> {
  return invoke<WuStatus>("get_wu_status");
}
export async function getPendingReboot(): Promise<boolean> {
  return invoke<boolean>("get_pending_reboot");
}

export async function launchRdp(hostname?: string): Promise<string> {
  return invoke<string>("launch_rdp", { hostname: hostname ?? "" });
}
export async function sendWol(macAddress: string): Promise<string> {
  return invoke<string>("send_wol", { macAddress });
}

export interface PortResult {
  Latency: number;
  Open: boolean;
  Port: number;
}
export async function testPortConnectivity(
  hostname: string,
  ports: number[]
): Promise<PortResult[]> {
  return invoke<PortResult[]>("test_port_connectivity", { hostname, ports });
}

export interface DashboardStats {
  biosDate: string;
  biosVer: string;
  diskTotalGB: number;
  diskUsedGB: number;
  ipAddress: string;
  lastBoot: string;
  lastLogon: string;
  loggedUser: string;
  manufacturer: string;
  model: string;
  osCaption: string;
  serialNum: string;
  totalRAM: number;
  uptimeDays: number;
  uptimeHours: number;
  usedRAM: number;
}
export interface DashboardIssue {
  badge: string;
  label: string;
  variant: string;
}
export async function getDashboardStats(): Promise<DashboardStats> {
  return invoke<DashboardStats>("get_dashboard_stats");
}
export async function getDashboardIssues(): Promise<DashboardIssue[]> {
  return invoke<DashboardIssue[]>("get_dashboard_issues");
}

export interface DriveInfo {
  filesystem: string;
  health: string;
  label: string;
  letter: string;
  totalGB: number;
  type: string;
  usedGB: number;
}
export async function getDrives(): Promise<DriveInfo[]> {
  return invoke<DriveInfo[]>("get_drives");
}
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
export async function getDiskPartitions(): Promise<DiskPartition[]> {
  return invoke<DiskPartition[]>("get_disk_partitions");
}
export interface BitlockerVolume {
  EncryptionMethod: string;
  EncryptionPercentage: number;
  MountPoint: string;
  ProtectionStatus: number;
}
export async function getBitlockerStatus(): Promise<BitlockerVolume[]> {
  return invoke<BitlockerVolume[]>("get_bitlocker_status");
}

export interface ProcessInfo {
  cpu: number;
  name: string;
  path: string;
  pid: number;
  ramMB: number;
  status: string;
  user: string;
}
export async function getProcesses(): Promise<ProcessInfo[]> {
  return invoke<ProcessInfo[]>("get_processes");
}
export async function killProcess(pid: number): Promise<void> {
  return invoke<void>("kill_process", { pid });
}

export interface ServiceInfo {
  display: string;
  name: string;
  startup: string;
  status: string;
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

export interface AdapterInfo {
  dns: string;
  gateway: string;
  ipv4: string;
  mac: string;
  name: string;
  speed: string;
  status: string;
  subnet: string;
}
export async function getNetworkAdapters(): Promise<AdapterInfo[]> {
  return invoke<AdapterInfo[]>("get_network_adapters");
}

export interface EventLogEntry {
  eventId: number;
  id: number;
  level: string;
  message: string;
  provider: string;
  source: string;
  time: string;
}
export async function getEvents(): Promise<EventLogEntry[]> {
  return invoke<EventLogEntry[]>("get_events");
}

export async function getSystemInfo(): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("get_system_info");
}

// ─── Workstation Features — uses runPs directly (no separate Tauri command needed) ──

export interface WorkstationFeatures {
  psRemotingEnabled: boolean;
  rdpEnabled: boolean;
  sccmInstalled: boolean;
  workstation: string;
}

const WORKSTATION_FEATURES_PS = `
$rdp   = try { (Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server' -Name fDenyTSConnections -EA Stop).fDenyTSConnections -eq 0 } catch { $false }
$psrem = try { if ((Get-Service WinRM -EA 0).Status -eq 'Running') { Test-WSMan -ComputerName localhost -EA 0 | Out-Null; $true } else { $false } } catch { $false }
$cs    = Get-CimInstance Win32_ComputerSystem
$ws    = if ($cs.PartOfDomain) { 'domain' } else { 'workgroup' }
$sccm  = (Test-Path "$env:SystemRoot\\CCM") -or ((Get-Service CcmExec -EA 0).Status -eq 'Running')
[PSCustomObject]@{ workstation=$ws; rdpEnabled=$rdp; psRemotingEnabled=$psrem; sccmInstalled=$sccm } | ConvertTo-Json -Compress
`.trim();

/** Check RDP, PSRemoting, SCCM, and workstation type via runPs. */
export async function checkWorkstationFeatures(): Promise<WorkstationFeatures> {
  const result = await runPs(WORKSTATION_FEATURES_PS, undefined, 10);
  if (!(result.success && result.stdout)) {
    throw new Error(result.stderr || "checkWorkstationFeatures failed");
  }
  return JSON.parse(result.stdout.trim());
}

export async function getSecurityLogs(): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("get_security_logs");
}

export interface InstalledSoftware {
  install_date: string;
  name: string;
  publisher: string;
  size_mb: number;
  version: string;
}
export async function getInstalledSoftware(): Promise<InstalledSoftware[]> {
  return invoke<InstalledSoftware[]>("get_installed_software");
}

export interface GpoResult {
  applied: boolean;
  details: string;
  name: string;
}
export async function getGroupPolicyResults(): Promise<GpoResult[]> {
  return invoke<GpoResult[]>("get_group_policy_results");
}
export async function runGpupdate(): Promise<string> {
  return invoke<string>("run_gpupdate");
}

export interface WindowsUpdateInfo {
  category: string;
  date: string;
  installed: boolean;
  kb: string;
  title: string;
}
export async function getUpdateHistory(): Promise<WindowsUpdateInfo[]> {
  return invoke<WindowsUpdateInfo[]>("get_update_history");
}

export async function runAppDiagPs(): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("run_app_diag_ps");
}
export async function collectDiagnosticEvents(): Promise<string[]> {
  return invoke<string[]>("collect_diagnostic_events");
}
export async function executeFix(fixId: string): Promise<string> {
  return invoke<string>("execute_fix", { fixId });
}

export interface LocalUserRecord {
  description: string;
  enabled: boolean;
  full_name: string;
  groups: string[];
  is_admin: boolean;
  last_logon: string | null;
  password_age: number;
  password_locked: boolean;
  username: string;
}
export async function getLocalUsers(): Promise<LocalUserRecord[]> {
  return invoke<LocalUserRecord[]>("get_local_users");
}
export async function disableLocalUser(username: string): Promise<void> {
  return invoke<void>("disable_local_user", { username });
}
export async function enableLocalUser(username: string): Promise<void> {
  return invoke<void>("enable_local_user", { username });
}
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

export async function saveApiKey(
  providerId: string,
  apiKey: string
): Promise<void> {
  return invoke<void>("save_api_key", { providerId, apiKey });
}
export async function deleteApiKey(providerId: string): Promise<void> {
  return invoke<void>("delete_api_key", { providerId });
}
export async function runHealthCheck(): Promise<string> {
  return invoke<string>("run_health_check");
}

export interface AttestResult {
  authorized: boolean;
  fingerprint: string;
  reason: string;
}
export async function runAttestation(): Promise<AttestResult> {
  return invoke<AttestResult>("run_attestation");
}
export async function getAttestationStatus(): Promise<AttestResult> {
  return invoke<AttestResult>("get_attestation_status");
}

export async function saveSmtpPassword(password: string): Promise<void> {
  return invoke<void>("save_smtp_password", { password });
}
export async function deleteSmtpPassword(): Promise<void> {
  return invoke<void>("delete_smtp_password");
}
export async function smtpPasswordExists(): Promise<boolean> {
  return invoke<boolean>("smtp_password_exists");
}

export interface AppConfig {
  aiModel?: string;
  aiProvider?: string;
  autoAnalyze?: boolean;
  autoDetect?: boolean;
  latencyThreshold?: number;
  pingInterval?: number;
  recheckOnChange?: boolean;
  smtpFrom?: string;
  smtpPassword?: string;
  smtpPort?: number;
  smtpProvider?: string;
  smtpServer?: string;
  smtpToAddr?: string;
  smtpUsername?: string;
  smtpUseTls?: boolean;
  snowInstance?: string;
  textMuted?: string;
  textPrimary?: string;
  textSecondary?: string;
}
export async function loadConfig(): Promise<AppConfig> {
  return invoke<AppConfig>("load_config");
}

function clampU32(v: number | undefined): number | undefined {
  if (v === undefined || !Number.isFinite(v)) {
    return undefined;
  }
  return Math.max(0, Math.min(Math.floor(v), 4_294_967_295));
}
export async function saveConfig(config: AppConfig): Promise<void> {
  const safe = {
    ...config,
    pingInterval: clampU32(config.pingInterval),
    latencyThreshold: clampU32(config.latencyThreshold),
  };
  return invoke<void>("save_config", { config: safe });
}

export async function detectLocalLlms(): Promise<DetectedLocalProvider[]> {
  return invoke<DetectedLocalProvider[]>("detect_local_llms");
}
export async function testLlmConnection(
  providerId: string
): Promise<LlmConnectionTest> {
  return invoke<LlmConnectionTest>("test_llm_connection", { providerId });
}
export async function listProviderModels(
  providerId: string
): Promise<string[]> {
  return invoke<string[]>("list_provider_models", { providerId });
}
export async function saveLlmConfig(config: {
  providers: LlmProviderEntry[];
  primaryId: string;
  fallbackEnabled: boolean;
  fallbackTimeoutSecs: number;
}): Promise<void> {
  return invoke<void>("save_llm_config", { config });
}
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

export interface LogEntry {
  eventId?: number;
  level: string;
  message: string;
  source: string;
  timestamp: string;
}
export async function exportLogs(
  logs: LogEntry[],
  format: string,
  path: string
): Promise<string> {
  return invoke<string>("export_logs", { logs, format, path });
}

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
