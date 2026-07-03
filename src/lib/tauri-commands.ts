// src/lib/tauri-commands.ts
//
// Typed wrappers around every Tauri invoke() call.
// Import these instead of calling invoke() directly.

import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import { runWithTerminalReporting } from "@/lib/terminal-reporter";
import type {
  AiAnalysisResult,
  DiagnosticResult,
  SmartDataRaw,
  SystemInfo,
} from "@/types/tauri-types";
import type { VaultStatusResponse } from "../features/vault/types";
import type { BatchJob, BatchJobSummary } from "@/features/batchops/types";
import type { NetMonSummary, NetworkLatencySample } from "@/features/netmon/types";
import type { EscalationTicket, EscalationBoardSummary } from "@/features/escalation/types";

// ─── Retry options ──────────────────────────────────────────────
export interface RetryOptions {
  maxRetries?: number;
  retryDelayMs?: number;
}

// Patterns that indicate non-transient errors (not worth retrying)
const NON_RETRYABLE_PATTERNS = [
  "invalid",
  "not found",
  "not available",
  "validation",
  "permission denied",
  "unauthorized",
  "forbidden",
  "bad request",
];

export function isRetryable(error: unknown): boolean {
  const msg = String(error).toLowerCase();
  return !NON_RETRYABLE_PATTERNS.some((p) => msg.includes(p));
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Safe invoke wrapper — throws a clear error when running outside Tauri
// (e.g. in browser dev mode via `npm run dev`).
// Supports configurable retry with exponential backoff for transient errors.
export async function safeInvoke<T>(
  cmd: string,
  args?: Record<string, unknown>,
  retryOpts?: RetryOptions
): Promise<T> {
  if (typeof tauriInvoke !== "function") {
    throw new Error(
      "[ShiroScout] Tauri invoke() is not available. " +
        `The command "${cmd}" can only run inside the Tauri desktop app. ` +
        "Run `npm run tauri dev` instead of `npm run dev`."
    );
  }

  const maxRetries = retryOpts?.maxRetries ?? 0;
  const retryDelayMs = retryOpts?.retryDelayMs ?? 1000;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await tauriInvoke<T>(cmd, args);
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isRetryable(err)) {
        const delay = retryDelayMs * 2 ** attempt;
        console.warn(
          `[safeInvoke] Retrying "${cmd}" after ${delay}ms (attempt ${attempt + 1}/${maxRetries})`
        );
        await sleep(delay);
      } else {
        break;
      }
    }
  }

  throw lastError;
}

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

// ─── Command Catalog ──────────────────────────────────────────

export interface CatalogCommandEntry {
  category: string;
  description: string;
  name: string;
  script: string;
  supports_remote: boolean;
  timeout_secs: number;
}

/** List all approved commands in the ShiroScout command catalog. */
export async function listCatalogCommands(): Promise<CatalogCommandEntry[]> {
  return safeInvoke<CatalogCommandEntry[]>("list_catalog_commands");
}

// ─── PowerShell commands ──────────────────────────────────────

/** Run arbitrary PowerShell via the Tauri PS bridge.
 *  Every call is auto-reported to the central TerminalPanel (bottom of screen)
 *  with styled [RUN]/[OUT]/[ERR]/[OK] lines. */
export async function runPs(
  cmd: string,
  target?: string,
  timeoutSecs?: number
): Promise<PsResult> {
  return runWithTerminalReporting(cmd, () =>
    safeInvoke<PsResult>("run_ps", { cmd, target, timeoutSecs })
  );
}

export async function getLocalHostname(): Promise<string> {
  return safeInvoke<string>("get_local_hostname");
}
export async function pingHost(host: string): Promise<number> {
  return safeInvoke<number>("ping_host", { host }, { maxRetries: 2 });
}
export async function checkPs7(): Promise<boolean> {
  return safeInvoke<boolean>("check_ps7");
}

export async function detectEnvironment(
  target?: string,
  isLocalhost?: boolean
): Promise<EnvironmentResult> {
  return safeInvoke<EnvironmentResult>("run_environment_detection", {
    target,
    isLocalhost: isLocalhost ?? true,
  });
}

export async function saveFixRecord(
  record: Omit<FixRecord, "id" | "created_at">
): Promise<number> {
  return safeInvoke<number>("save_fix_record", {
    record: { ...record, created_at: new Date().toISOString() },
  });
}
export async function getFixHistory(limit = 100): Promise<FixRecord[]> {
  return safeInvoke<FixRecord[]>("get_fix_history", { limit });
}
export async function getMachineFixHistory(
  machine: string,
  limit = 50
): Promise<FixRecord[]> {
  return safeInvoke<FixRecord[]>("get_machine_fix_history", { machine, limit });
}
export async function getSimilarFixContext(
  issueKeywords: string,
  eventIds: number[],
  limit = 10
): Promise<string> {
  return safeInvoke<string>("get_similar_fix_context", {
    issueKeywords,
    eventIds,
    limit,
  });
}
export async function clearFixHistory(): Promise<number> {
  return safeInvoke<number>("clear_fix_history");
}

export interface AiChatResponse {
  content: string;
  fixCommands: AiFixCommand[];
}

export interface AiFixCommand {
  command: string;
  description: string;
  fixId: string;
  isKnownFix: boolean;
}

export async function aiChat(
  systemPrompt: string,
  userMessage: string
): Promise<AiChatResponse> {
  return safeInvoke<AiChatResponse>("ai_chat", { systemPrompt, userMessage });
}
export async function aiAnalyzeSession(
  computerName: string,
  osVersion: string,
  events: string[]
): Promise<AiAnalysisResult> {
  return safeInvoke<AiAnalysisResult>("ai_analyze_session", {
    computerName,
    osVersion,
    events,
  });
}
export async function getApiKeyStatus(): Promise<boolean> {
  return safeInvoke<boolean>("get_api_key_status");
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
  return safeInvoke<string>("test_smtp_connection", {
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

// ─── ServiceNow / Jira Webhooks (Phase 2 — Item 6) ────────────

/** Test a ServiceNow connection by fetching a single incident. */
export async function testServicenowConnection(
  instance: string,
  username: string,
  password: string
): Promise<string> {
  return safeInvoke<string>("test_servicenow_connection", {
    instance,
    username,
    password,
  }, { maxRetries: 1 });
}

export interface CmdbSyncResult {
  success: boolean;
  cmdbType: string;
  action: string;
  assetId: string;
  message: string;
}

/** Test connection to corporate CMDB (Snipe-IT or ServiceNow) */
export async function cmdbTestConnection(
  cmdbType: string,
  url: string,
  tokenOrPass: string,
  username?: string
): Promise<string> {
  return safeInvoke<string>("cmdb_test_connection", {
    cmdbType,
    url,
    tokenOrPass,
    username: username ?? null,
  });
}

/** Sync active workstation discoveries natively to configured corporate CMDB */
export async function cmdbSyncWorkstation(): Promise<CmdbSyncResult> {
  return safeInvoke<CmdbSyncResult>("cmdb_sync_workstation");
}

/** Create an incident in ServiceNow. */
export async function sendToServicenow(
  instance: string,
  username: string,
  password: string,
  shortDescription: string,
  description: string,
  category?: string,
  callerId?: string
): Promise<string> {
  return safeInvoke<string>("send_to_servicenow", {
    instance,
    username,
    password,
    shortDescription,
    description,
    category: category ?? null,
    callerId: callerId ?? null,
  });
}

/** Test a Jira connection by fetching server info. */
export async function testJiraConnection(
  jiraUrl: string,
  email: string,
  token: string
): Promise<string> {
  return safeInvoke<string>("test_jira_connection", { jiraUrl, email, token }, { maxRetries: 1 });
}

/** Create an issue in Jira. */
export async function sendToJira(
  jiraUrl: string,
  email: string,
  token: string,
  projectKey: string,
  summary: string,
  description: string,
  priority?: string,
  issueType?: string
): Promise<string> {
  return safeInvoke<string>("send_to_jira", {
    jiraUrl,
    email,
    token,
    projectKey,
    summary,
    description,
    priority: priority ?? null,
    issueType: issueType ?? null,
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
  return safeInvoke<WuStatus>("get_wu_status");
}
export async function getPendingReboot(): Promise<boolean> {
  return safeInvoke<boolean>("get_pending_reboot");
}

export async function launchRdp(hostname?: string): Promise<string> {
  return safeInvoke<string>("launch_rdp", { hostname: hostname ?? "" }, { maxRetries: 1 });
}
export async function sendWol(macAddress: string): Promise<string> {
  return safeInvoke<string>("send_wol", { macAddress }, { maxRetries: 2 });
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
  return safeInvoke<PortResult[]>("test_port_connectivity", {
    hostname,
    ports,
  }, { maxRetries: 1 });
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
  return safeInvoke<DashboardStats>("get_dashboard_stats", undefined, {
    maxRetries: 2,
  });
}
export async function getDashboardIssues(): Promise<DashboardIssue[]> {
  return safeInvoke<DashboardIssue[]>("get_dashboard_issues", undefined, {
    maxRetries: 2,
  });
}

// ─── Native Dashboard Metrics (fast, no PowerShell) ────────────
export interface DashboardData {
  assetTag: string;
  biosDate: string;
  biosVersion: string;
  cpuBaseSpeed: string;
  cpuBaseSpeedGhz: number;
  cpuCores: number;
  cpuCurrentUsage: number;
  cpuMaxSpeed: string;

  // CPU Metrics
  cpuModel: string;
  cpuThreads: number;
  cpuUsagePercent: number;
  diskCPercentage: number;
  diskCSubtext: string;
  diskCText: string;
  domainName: string;
  domainOrWorkgroup: string;
  environmentType: string;
  gpuDriver: string;
  gpuDriverVersion: string;
  gpuModel: string;

  // GPU
  gpuName: string;
  gpuVram: string;
  gpuVramMb: number;
  hardwareSummary: string;

  // Machine Info Card
  hostname: string;
  ipAddress: string;
  isDomain: boolean;
  lastBootText: string;
  lastLogon: string;
  loggedInUser: string;
  machineSerial: string;

  // Motherboard / BIOS
  mbManufacturer: string;
  mbModel: string;
  mbSerial: string;
  memoryPercentage: number;
  memorySubtext: string;
  // Top Bar Metric Row
  memoryText: string;
  osArchitecture: string;
  osCaption: string;
  osFriendlyName: string;
  osInstallDate: string;
  osLastBoot: string;
  osLicense: string;

  // OS Extended
  osName: string;
  osUptimeDetailed: string;
  osVersion: string;
  ramAvailableGb: number;
  ramAvailableRaw: string;
  ramInUseGb: number;
  ramInUseRaw: string;
  ramSlotsUsed: number;
  ramSpeed: string;
  ramSpeedMhz: number;
  ramTotalGb: number;

  // RAM Metrics
  ramTotalRaw: string;
  ramUsagePercentage: number;
  uptimeSubtext: string;
  uptimeText: string;
}
export async function fetchLocalDashboard(): Promise<DashboardData> {
  return safeInvoke<DashboardData>("fetch_local_dashboard", undefined, {
    maxRetries: 1,
  });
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
  return safeInvoke<DriveInfo[]>("get_drives", undefined, { maxRetries: 2 });
}
export async function getSmartData(): Promise<SmartDataRaw> {
  return safeInvoke<SmartDataRaw>("get_smart_data", undefined, {
    maxRetries: 2,
  });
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
  return safeInvoke<DiskPartition[]>("get_disk_partitions", undefined, {
    maxRetries: 2,
  });
}
export interface BitlockerVolume {
  EncryptionMethod: string;
  EncryptionPercentage: number;
  MountPoint: string;
  ProtectionStatus: number;
}
export async function getBitlockerStatus(): Promise<BitlockerVolume[]> {
  return safeInvoke<BitlockerVolume[]>("get_bitlocker_status", undefined, {
    maxRetries: 2,
  });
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
  return safeInvoke<ProcessInfo[]>("get_processes", undefined, {
    maxRetries: 2,
  });
}
export async function killProcess(pid: number): Promise<void> {
  return safeInvoke<void>("kill_process", { pid });
}

export interface ServiceInfo {
  critical?: boolean;
  description?: string;
  display: string;
  name: string;
  pid?: number;
  startup: string;
  status: string;
}
export async function getServices(target?: string): Promise<ServiceInfo[]> {
  return safeInvoke<ServiceInfo[]>(
    "get_services",
    { target: target ?? null },
    { maxRetries: 2 }
  );
}
export async function startService(
  name: string,
  target?: string
): Promise<void> {
  return safeInvoke<void>("start_service", { name, target: target ?? null });
}
export async function stopService(
  name: string,
  target?: string
): Promise<void> {
  return safeInvoke<void>("stop_service", { name, target: target ?? null });
}
export async function restartService(
  name: string,
  target?: string
): Promise<void> {
  return safeInvoke<void>("restart_service", { name, target: target ?? null });
}

// ─── Scheduled Tasks (local + remote) ──────────────────────────

export interface ScheduledTaskInfo {
  author: string | null;
  description: string | null;
  enabled: boolean | null;
  last_run: string | null;
  name: string;
  next_run: string | null;
  path: string;
  /** PowerShell TaskState enum: 1=Disabled 2=Queued 3=Ready 4=Running */
  state: number;
}

export async function getScheduledTasks(
  target?: string
): Promise<ScheduledTaskInfo[]> {
  return safeInvoke<ScheduledTaskInfo[]>("get_scheduled_tasks", {
    target: target ?? null,
  });
}
export async function startScheduledTask(
  name: string,
  path: string,
  target?: string
): Promise<void> {
  return safeInvoke<void>("start_scheduled_task", {
    name,
    path,
    target: target ?? null,
  });
}
export async function stopScheduledTask(
  name: string,
  path: string,
  target?: string
): Promise<void> {
  return safeInvoke<void>("stop_scheduled_task", {
    name,
    path,
    target: target ?? null,
  });
}
export async function enableScheduledTask(
  name: string,
  path: string,
  target?: string
): Promise<void> {
  return safeInvoke<void>("enable_scheduled_task", {
    name,
    path,
    target: target ?? null,
  });
}
export async function disableScheduledTask(
  name: string,
  path: string,
  target?: string
): Promise<void> {
  return safeInvoke<void>("disable_scheduled_task", {
    name,
    path,
    target: target ?? null,
  });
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
  return safeInvoke<AdapterInfo[]>("get_network_adapters", undefined, {
    maxRetries: 2,
  });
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
  return safeInvoke<EventLogEntry[]>("get_events", undefined, {
    maxRetries: 2,
  });
}

export async function getSystemInfo(): Promise<SystemInfo> {
  return safeInvoke<SystemInfo>("get_system_info", undefined, {
    maxRetries: 2,
  });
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

export async function getSecurityLogs(): Promise<EventLogEntry[]> {
  return safeInvoke<EventLogEntry[]>("get_security_logs", undefined, { maxRetries: 2 });
}

export interface SecurityLogSummary {
  criticalCount: number;
  errorCount: number;
  infoCount: number;
  recentEvents: EventLogEntry[];
  totalEvents: number;
  warningCount: number;
}

export interface InstalledSoftware {
  install_date: string;
  name: string;
  publisher: string;
  size_mb: number;
  version: string;
}
export async function getInstalledSoftware(): Promise<InstalledSoftware[]> {
  return safeInvoke<InstalledSoftware[]>("get_installed_software", undefined, { maxRetries: 2 });
}

// ─── Group Policy (Phase 2) ────────────────────────────────────

export interface GpoResult {
  applied: boolean;
  details: string;
  name: string;
}

export interface GpResultSummary {
  applied_gpos: GpoResult[];
  computer_name: string;
  denied_gpos: GpoResult[];
  domain: string;
  last_gp_update: string;
  site: string;
}

export interface DomainTrustStatus {
  dc_name: string;
  domain_name: string;
  secure_channel_ok: boolean;
  trust_type: string;
}

/** Run gpupdate with optional target ("computer" | "user") and boot flag. */
export async function gpRunUpdate(
  target?: string,
  boot?: boolean
): Promise<string> {
  return safeInvoke<string>("gp_run_update", {
    target: target ?? null,
    boot: boot ?? null,
  });
}

/** Run gpresult /r and return a structured summary. */
export async function gpGetResult(): Promise<GpResultSummary> {
  return safeInvoke<GpResultSummary>("gp_get_result");
}

/** Generate an HTML gpresult report and return the file path. */
export async function gpGetHtmlReport(): Promise<string> {
  return safeInvoke<string>("gp_get_html_report");
}

/** Test the domain secure channel. */
export async function gpTestSecureChannel(): Promise<DomainTrustStatus> {
  return safeInvoke<DomainTrustStatus>("gp_test_secure_channel");
}

/** Run dcdiag against a specific DC (or localhost). */
export async function gpRunDcdiag(dcName?: string): Promise<string> {
  return safeInvoke<string>("gp_run_dcdiag", { dcName: dcName ?? null });
}

/** List domain controllers via nltest. */
export async function gpListDomainControllers(
  domainName?: string
): Promise<string> {
  return safeInvoke<string>("gp_list_domain_controllers", {
    domainName: domainName ?? null,
  });
}

/** Sync time with domain controller via w32tm. */
export async function gpSyncTime(): Promise<string> {
  return safeInvoke<string>("gp_sync_time");
}

/** List Kerberos tickets via klist. */
export async function gpListKerberosTickets(): Promise<string> {
  return safeInvoke<string>("gp_list_kerberos_tickets");
}

/** Run dsregcmd /status for Azure AD / Entra ID status. */
export async function gpDsregcmdStatus(): Promise<string> {
  return safeInvoke<string>("gp_dsregcmd_status");
}

/** Run whoami /groups to list group memberships. */
export async function gpWhoamiGroups(): Promise<string> {
  return safeInvoke<string>("gp_whoami_groups");
}

/** Run net config workstation for domain info. */
export async function gpNetConfigWorkstation(): Promise<string> {
  return safeInvoke<string>("gp_net_config_workstation");
}

/** Check GPO operational logs for errors. */
export async function gpCheckGpoErrors(maxEvents?: number): Promise<string> {
  return safeInvoke<string>("gp_check_gpo_errors", {
    maxEvents: maxEvents ?? null,
  });
}

/** List logon/logoff scripts from registry. */
export async function gpListLogonScripts(): Promise<string> {
  return safeInvoke<string>("gp_list_logon_scripts");
}

/** Check NETLOGON and SYSVOL share availability. */
export async function gpCheckDomainShares(): Promise<string> {
  return safeInvoke<string>("gp_check_domain_shares");
}

export interface WindowsUpdateInfo {
  category: string;
  date: string;
  installed: boolean;
  kb: string;
  title: string;
}
export async function getUpdateHistory(): Promise<WindowsUpdateInfo[]> {
  return safeInvoke<WindowsUpdateInfo[]>("get_update_history", undefined, { maxRetries: 2 });
}

export async function runAppDiagPs(): Promise<DiagnosticResult> {
  return safeInvoke<DiagnosticResult>("run_app_diag_ps", undefined, { maxRetries: 1 });
}
export async function collectDiagnosticEvents(): Promise<string[]> {
  return safeInvoke<string[]>("collect_diagnostic_events");
}
export async function executeFix(fixId: string): Promise<string> {
  return safeInvoke<string>("execute_fix", { fixId });
}

// ─── RCA Agent (Phase 2 — Two-Agent Pipeline) ────────────────

export interface RcaTriageSummary {
  logsScanned: string[];
  timeRangeHours: number;
  topEventIds: number[];
  topSources: string[];
  totalFilteredNoise: number;
  totalRelevantEvents: number;
}

export interface RcaFixCommand {
  command: string;
  description: string;
  fixId: string;
  isKnownFix: boolean;
}

export interface RcaFinding {
  confidence: number;
  description: string;
  fixCommands: RcaFixCommand[];
  matchedFixId: string;
  relatedEventIds: number[];
  requiresReboot: boolean;
  rootCauseCategory: string;
  severity: string;
  title: string;
}

export interface RcaPastFix {
  command: string;
  createdAt: string;
  issue: string;
  level: string;
  machine: string;
  result: string;
}

export interface RcaResult {
  findings: RcaFinding[];
  modelUsed: string;
  overallConfidence: number;
  rcaDurationMs: number;
  rcaId: string;
  similarPastFixes: RcaPastFix[];
  triageSummary: RcaTriageSummary;
  userComplaint: string;
}

/** Quick scan + RCA: Triage quick scan followed by RCA analysis. */
export async function rcaQuickScan(
  hoursBack?: number,
  userComplaint?: string
): Promise<RcaResult> {
  return safeInvoke<RcaResult>("rca_quick_scan", {
    hoursBack: hoursBack ?? 24,
    userComplaint: userComplaint ?? null,
  });
}

/** Deep scan + RCA: Triage deep scan followed by RCA analysis. */
export async function rcaDeepScan(
  hoursBack?: number,
  userComplaint?: string
): Promise<RcaResult> {
  return safeInvoke<RcaResult>("rca_deep_scan", {
    hoursBack: hoursBack ?? 24,
    userComplaint: userComplaint ?? null,
  });
}

/** RCA-only: analyze already-triaged events. */
export async function rcaAnalyze(
  triageResultJson: string,
  userComplaint?: string
): Promise<RcaResult> {
  return safeInvoke<RcaResult>("rca_analyze", {
    triageResultJson,
    userComplaint: userComplaint ?? null,
  });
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
  return safeInvoke<LocalUserRecord[]>("get_local_users");
}
export async function disableLocalUser(username: string): Promise<void> {
  return safeInvoke<void>("disable_local_user", { username });
}
export async function enableLocalUser(username: string): Promise<void> {
  return safeInvoke<void>("enable_local_user", { username });
}
export async function resetLocalUserPassword(
  username: string,
  newPassword: string,
  mustChange = false
): Promise<void> {
  return safeInvoke<void>("reset_local_user_password", {
    username,
    newPassword,
    mustChange,
  });
}

export async function saveApiKey(
  providerId: string,
  apiKey: string
): Promise<void> {
  return safeInvoke<void>("save_api_key", { providerId, apiKey });
}
export async function deleteApiKey(providerId: string): Promise<void> {
  return safeInvoke<void>("delete_api_key", { providerId });
}
export async function runHealthCheck(): Promise<string> {
  return safeInvoke<string>("run_health_check");
}

export interface HealthFinding {
  category: string;
  /** The resolved PowerShell command for the fix (populated by Rust rca::resolve_fix_id). */
  command: string;
  currentValue: string;
  description: string;
  fixId: string;
  passed: boolean;
  recommendedValue: string;
  severity: string;
  title: string;
}

export async function runHealthSnapshot(): Promise<HealthFinding[]> {
  return safeInvoke<HealthFinding[]>("run_health_snapshot");
}

export async function runHealthSnapshotNative(): Promise<HealthFinding[]> {
  return safeInvoke<HealthFinding[]>("run_health_snapshot_native");
}

export interface AttestResult {
  authorized: boolean;
  fingerprint: string;
  reason: string;
}
export async function runAttestation(): Promise<AttestResult> {
  return safeInvoke<AttestResult>("run_attestation");
}
export async function getAttestationStatus(): Promise<AttestResult> {
  return safeInvoke<AttestResult>("get_attestation_status");
}

export async function saveSmtpPassword(password: string): Promise<void> {
  return safeInvoke<void>("save_smtp_password", { password });
}
export async function deleteSmtpPassword(): Promise<void> {
  return safeInvoke<void>("delete_smtp_password");
}
export async function smtpPasswordExists(): Promise<boolean> {
  return safeInvoke<boolean>("smtp_password_exists");
}

export interface AppConfig {
  appPin?: string;
  idleTimeoutMinutes?: number;
  aiModel?: string;
  aiProvider?: string;
  autoAnalyze?: boolean;
  autoDetect?: boolean;
  jiraEmail?: string;
  jiraProject?: string;
  jiraToken?: string;
  jiraUrl?: string;
  labSimulationMode?: boolean;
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
  snowCategory?: string;
  snowInstance?: string;
  snowPassword?: string;
  snowUsername?: string;
  textMuted?: string;
  textPrimary?: string;
  textSecondary?: string;
  cmdbType?: string;
  cmdbUrl?: string;
  cmdbUsername?: string;
  cmdbPassword?: string;
  cmdbApiToken?: string;
  cmdbModelId?: string;
  cmdbStatusId?: string;
}
export async function loadConfig(): Promise<AppConfig> {
  return safeInvoke<AppConfig>("load_config");
}

export function clampU32(v: number | undefined): number | undefined {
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
  return safeInvoke<void>("save_config", { config: safe });
}

export async function detectLocalLlms(): Promise<DetectedLocalProvider[]> {
  return safeInvoke<DetectedLocalProvider[]>("detect_local_llms");
}
export async function testLlmConnection(
  providerId: string
): Promise<LlmConnectionTest> {
  return safeInvoke<LlmConnectionTest>("test_llm_connection", { providerId });
}
export async function listProviderModels(
  providerId: string
): Promise<string[]> {
  return safeInvoke<string[]>("list_provider_models", { providerId });
}
export async function saveLlmConfig(config: {
  providers: LlmProviderEntry[];
  primaryId: string;
  fallbackEnabled: boolean;
  fallbackTimeoutSecs: number;
}): Promise<void> {
  return safeInvoke<void>("save_llm_config", { config });
}
export async function loadLlmConfig(): Promise<{
  providers: LlmProviderEntry[];
  primaryId: string;
  fallbackEnabled: boolean;
  fallbackTimeoutSecs: number;
}> {
  return safeInvoke<{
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
  return safeInvoke<string>("export_logs", { logs, format, path });
}

// ─── AD User Management (Phase 2) ─────────────────────────────

export interface ADUserRecord {
  department: string;
  display_name: string;
  email: string;
  enabled: boolean;
  groups: string[];
  last_logon: string;
  locked: boolean;
  ou: string;
  password_expired: boolean;
  sam_account: string;
  title: string;
}

/** Search Active Directory for users matching a query. */
export async function adSearchUsers(
  query: string,
  limit?: number
): Promise<ADUserRecord[]> {
  return safeInvoke<ADUserRecord[]>("ad_search_users", {
    query,
    limit: limit ?? null,
  });
}

/** Unlock an AD user account. */
export async function adUnlockUser(samAccount: string): Promise<void> {
  return safeInvoke<void>("ad_unlock_user", { samAccount });
}

/** Enable an AD user account. */
export async function adEnableUser(samAccount: string): Promise<void> {
  return safeInvoke<void>("ad_enable_user", { samAccount });
}

/** Disable an AD user account. */
export async function adDisableUser(samAccount: string): Promise<void> {
  return safeInvoke<void>("ad_disable_user", { samAccount });
}

/** Reset an AD user's password. */
export async function adResetPassword(
  samAccount: string,
  newPassword: string
): Promise<void> {
  return safeInvoke<void>("ad_reset_password", { samAccount, newPassword });
}

/** Get detailed properties for a single AD user. */
export async function adGetUserProperties(samAccount: string): Promise<string> {
  return safeInvoke<string>("ad_get_user_properties", { samAccount });
}

// ─── SCCM / ConfigMgr (Phase 2) ────────────────────────────────

export interface SccmUpdateInfo {
  category: string;
  kb: string;
  severity: string;
  size: string;
  status: string;
  title: string;
}

export interface SccmApplication {
  deadline: string;
  name: string;
  status: string;
  type: string;
  version: string;
}

export interface SccmHealthStatus {
  assignedSite: string;
  ccmExecRunning: boolean;
  clientVersion: string;
  lastPolicyRequest: string;
  wmiNamespaceAccessible: boolean;
}

/** Trigger a ConfigMgr client schedule by its schedule ID GUID. */
export async function sccmTriggerSchedule(scheduleId: string): Promise<string> {
  return safeInvoke<string>("sccm_trigger_schedule", { scheduleId });
}

/** Get SCCM update status from the ConfigMgr client WMI store. */
export async function sccmGetUpdates(): Promise<SccmUpdateInfo[]> {
  return safeInvoke<SccmUpdateInfo[]>("sccm_get_updates");
}

/** Get available applications from SCCM Software Center. */
export async function sccmGetSoftwareCenter(): Promise<SccmApplication[]> {
  return safeInvoke<SccmApplication[]>("sccm_get_software_center");
}

/** Install an SCCM application by name. */
export async function sccmInstallApplication(appName: string): Promise<string> {
  return safeInvoke<string>("sccm_install_application", { appName });
}

/** Restart the CcmExec service. */
export async function sccmRestartCcmExec(): Promise<string> {
  return safeInvoke<string>("sccm_restart_ccmexec");
}

/** Get the last N lines from the CcmExec log file. */
export async function sccmGetLog(tailLines?: number): Promise<string> {
  return safeInvoke<string>("sccm_get_log", { tailLines: tailLines ?? null });
}

/** Run the SCCM client repair tool. */
export async function sccmRepairClient(): Promise<string> {
  return safeInvoke<string>("sccm_repair_client");
}

/** Check SCCM client health status. */
export async function sccmCheckHealth(): Promise<SccmHealthStatus> {
  return safeInvoke<SccmHealthStatus>("sccm_check_health");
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

// ─── Cmdlet Reference (Tier 3) ──────────────────────────────────

export interface CmdletField {
  description: string;
  field_type: string;
  name: string;
}

export interface CmdletQueryResult {
  cmdlet_name: string;
  description: string;
  example_usage: string;
  fields_json: string; // JSON array of CmdletField
  ps_version_notes: string;
}

/** Query a single cmdlet reference by exact name. */
export async function queryCmdlet(
  cmdletName: string
): Promise<CmdletQueryResult | null> {
  return safeInvoke<CmdletQueryResult | null>("query_cmdlet", { cmdletName });
}

/** Search cmdlet references by partial name match. */
export async function searchCmdlets(
  query: string
): Promise<CmdletQueryResult[]> {
  return safeInvoke<CmdletQueryResult[]>("search_cmdlets", { query });
}

/** List all cmdlets in the reference database. */
export async function listCmdlets(): Promise<CmdletQueryResult[]> {
  return safeInvoke<CmdletQueryResult[]>("list_cmdlets");
}

// ─── Remote Registry Browser (Item 3) ──────────────────────────

export interface RegistryKeyInfo {
  lastModified: string;
  name: string;
  subkeyCount: number;
  valueCount: number;
}

export interface RegistryValueInfo {
  data: string;
  name: string;
  type: string;
}

/** List subkeys under a registry path (e.g. "HKLM:\\SOFTWARE\\Microsoft"). */
export async function getRegistryKeys(
  path: string
): Promise<RegistryKeyInfo[]> {
  return safeInvoke<RegistryKeyInfo[]>("get_registry_keys", { path });
}

/** List values under a registry path. */
export async function getRegistryValues(
  path: string
): Promise<RegistryValueInfo[]> {
  return safeInvoke<RegistryValueInfo[]>("get_registry_values", { path });
}

/** Set a registry value. Supports String, DWord, QWord, Binary, MultiString. */
export async function setRegistryValue(
  path: string,
  name: string,
  value: string,
  valueType: string
): Promise<void> {
  return safeInvoke<void>("set_registry_value", {
    path,
    name,
    value,
    valueType,
  });
}

/** Delete a registry value. */
export async function deleteRegistryValue(
  path: string,
  name: string
): Promise<void> {
  return safeInvoke<void>("delete_registry_value", { path, name });
}

/** Delete a registry key (and all subkeys/values). */
export async function deleteRegistryKey(path: string): Promise<void> {
  return safeInvoke<void>("delete_registry_key", { path });
}

// ─── File Explorer Integration (Item 8) ────────────────────────

export interface FileEntry {
  attributes: string;
  isDir: boolean;
  lastModified: string;
  name: string;
  sizeBytes: number;
}

export interface FileInfoDetail {
  attributes: string;
  created: string;
  extension: string;
  fullPath: string;
  isDir: boolean;
  lastAccessed: string;
  lastModified: string;
  name: string;
  owner: string;
  sizeBytes: number;
  sizeDisplay: string;
}

/** List directory contents. */
export async function getDirectoryContents(
  dirPath: string
): Promise<FileEntry[]> {
  return safeInvoke<FileEntry[]>("get_directory_contents", { dirPath });
}

/** Get detailed file/folder info. */
export async function getFileInfo(filePath: string): Promise<FileInfoDetail> {
  return safeInvoke<FileInfoDetail>("get_file_info", { filePath });
}

/** Open a file location in Windows Explorer. */
export async function openFileLocation(filePath: string): Promise<string> {
  return safeInvoke<string>("open_file_location", { filePath });
}

/** Delete a file or empty directory. */
export async function deleteFile(filePath: string): Promise<void> {
  return safeInvoke<void>("delete_file", { filePath });
}

/** Copy a file or directory. */
export async function copyFile(
  source: string,
  destination: string
): Promise<void> {
  return safeInvoke<void>("copy_file", { source, destination });
}

/** Move a file or directory. */
export async function moveFile(
  source: string,
  destination: string
): Promise<void> {
  return safeInvoke<void>("move_file", { source, destination });
}

/** Capture all connected monitors and return them as base64-encoded PNG data URLs. */
export async function captureAllScreens(): Promise<string[]> {
  return safeInvoke<string[]>("capture_all_screens");
}

/** Save a screenshot (base64 PNG data URL) to C:\ShiroScout_Logs\screenshots\ */
export async function saveScreenshot(dataUrl: string): Promise<string> {
  return safeInvoke<string>("save_screenshot", { dataUrl });
}

// ─── Session Recording (Phase 2 — Item 9) ─────────────────────

export interface SessionStartPayload {
  domain: string;
  loggedUser: string;
  manufacturer: string;
  model: string;
  osCaption: string;
  osVersion: string;
  serial: string;
}

export interface PsCommandPayload {
  command: string;
  commandTruncated: string;
  durationMs: number;
  exitCode: number;
  outputSummary: string;
  page: string;
  success: boolean;
}

export interface HealthSnapshotPayload {
  failed: number;
  findings: HealthFindingPayload[];
  passed: number;
  totalChecks: number;
}

export interface HealthFindingPayload {
  category: string;
  currentValue: string;
  description: string;
  passed: boolean;
  recommendedValue: string;
  severity: string;
  title: string;
}

export interface SystemSnapshotPayload {
  biosDate: string;
  biosVer: string;
  cpuCores: number;
  cpuName: string;
  cpuThreads: number;
  cpuUsePct: number;
  diskTotalGb: number;
  diskUsedGb: number;
  gpuName: string;
  gpuVramMb: number;
  ipv4: string;
  mac: string;
  osArch: string;
  osName: string;
  osVersion: string;
  totalRamGb: number;
  uptime: string;
  usedRamGb: number;
}

export interface FixAppliedPayload {
  command: string;
  description: string;
  durationMs: number;
  fixId: string;
  outputSummary: string;
  success: boolean;
}

export interface SessionEvent {
  computerName: string;
  eventType: string;
  payload: Record<string, unknown>;
  sessionId: string;
  timestamp: string;
}

export interface SessionSummary {
  computerName: string;
  healthFailed: number;
  healthPassed: number;
  sessionStart: string;
  totalEvents: number;
  totalFixesApplied: number;
  totalHealthSnapshots: number;
  totalPsCommands: number;
}

/** Start a new session recording. Call once on app launch. */
export async function sessionStart(
  computerName: string,
  payload: SessionStartPayload
): Promise<string> {
  return safeInvoke<string>("session_start", {
    computerName,
    ...payload,
  });
}

/** Record a PowerShell command execution. */
export async function sessionRecordPsCommand(
  payload: PsCommandPayload
): Promise<void> {
  return safeInvoke<void>("session_record_ps_command", { payload });
}

/** Record a health snapshot. */
export async function sessionRecordHealthSnapshot(
  payload: HealthSnapshotPayload
): Promise<void> {
  return safeInvoke<void>("session_record_health_snapshot", { payload });
}

/** Record a system snapshot. */
export async function sessionRecordSystemSnapshot(
  payload: SystemSnapshotPayload
): Promise<void> {
  return safeInvoke<void>("session_record_system_snapshot", { payload });
}

/** Record a fix applied. */
export async function sessionRecordFixApplied(
  payload: FixAppliedPayload
): Promise<void> {
  return safeInvoke<void>("session_record_fix_applied", { payload });
}

/** Get the current session ID. */
export async function sessionGetId(): Promise<string> {
  return safeInvoke<string>("session_get_id");
}

/** Get the current session summary. */
export async function sessionGetSummary(): Promise<SessionSummary> {
  return safeInvoke<SessionSummary>("session_get_summary");
}

/** Query all events for the current session. */
export async function sessionQueryEvents(): Promise<SessionEvent[]> {
  return safeInvoke<SessionEvent[]>("session_query_events");
}

/** Export the current session as an HTML report. Returns the file path. */
export async function sessionExportHtml(): Promise<string> {
  return safeInvoke<string>("session_export_html");
}

/** Export the current session as a JSON report. Returns the file path. */
export async function sessionExportJson(): Promise<string> {
  return safeInvoke<string>("session_export_json");
}

// ── Discovery / Hostname / Credentials ─────────────────────────

export interface DiscoveryResult {
  DomainName?: string;
  Message: string;
  OpenPorts: number[];
  RequiresCreds: boolean;
  Status: string;
  TargetType: string;
}

export interface ScanResult {
  error?: string;
  output: string;
  success: boolean;
}

/** Run triage discovery on a target hostname/IP. */
export async function discoverTarget(target: string): Promise<DiscoveryResult> {
  return safeInvoke<DiscoveryResult>("discover_target", { target }, { maxRetries: 2 });
}

/** Run comprehensive remote readiness checks (DNS, ICMP, ports, WSMan, CIM, DCOM). */
export async function checkReadiness(
  target: string
): Promise<import("../features/host-management/types").ReadinessResult> {
  return safeInvoke<import("../features/host-management/types").ReadinessResult>("check_readiness", { target }, { maxRetries: 2 });
}

/** Fetch dashboard data from a remote target using Get-CimInstance.
 *  Returns the same DashboardData struct so the frontend renders identically. */
export async function fetchRemoteDashboard(
  target: string
): Promise<DashboardData> {
  return safeInvoke<DashboardData>("fetch_remote_dashboard", { target }, { maxRetries: 1 });
}

/** Get hostname search history. */
export async function getHostHistory(): Promise<string[]> {
  return safeInvoke<string[]>("get_host_history");
}

/** Add a hostname to search history. */
export async function addHostToHistory(target: string): Promise<void> {
  return safeInvoke<void>("add_host_to_history", { target });
}

/** Clear all hostname history. */
export async function clearHostHistory(): Promise<void> {
  return safeInvoke<void>("clear_host_history");
}

/** Store credentials for a target. */
export async function storeCredential(
  target: string,
  username: string,
  password: string
): Promise<void> {
  return safeInvoke<void>("store_credential", { target, username, password });
}

/** Get stored credential username for a target. */
export async function getCredentialUsername(
  target: string
): Promise<string | null> {
  return safeInvoke<string | null>("get_credential_username", { target });
}

/** Clear stored credentials for a target. */
export async function clearCredential(target: string): Promise<void> {
  return safeInvoke<void>("clear_credential", { target });
}

/** Check if credentials exist for a target. */
export async function hasCredential(target: string): Promise<boolean> {
  return safeInvoke<boolean>("has_credential", { target });
}

/** List all targets with stored credentials. */
export async function listCredentialTargets(): Promise<string[]> {
  return safeInvoke<string[]>("list_credential_targets");
}

/** Run hardware/software scan on a target. */
export async function runScan(target: string): Promise<ScanResult> {
  return safeInvoke<ScanResult>("run_scan", { target });
}

/** Bootstrap a target (enable WinRM, set registry, set private network). */
export async function bootstrapTarget(target: string): Promise<ScanResult> {
  return safeInvoke<ScanResult>("bootstrap_target", { target });
}

// ─── Ticket System ─────────────────────────────────────────────

export interface TicketEmailInput {
  body: string;
  encryption: string;
  fromAddr: string;
  password?: string | null;
  port: number;
  server: string;
  subject: string;
  toAddr: string;
  username?: string | null;
}

/** Send a ticket email via SMTP. */
export async function sendToSmtp(input: TicketEmailInput): Promise<string> {
  return safeInvoke<string>("send_ticket_email", { input }, { maxRetries: 1 });
}

// ─── Webhook Commands ────────────────────────────────────────────────

export interface WebhookSendInput {
  authPassword?: string | null;
  authToken?: string | null;
  authType: string;
  authUsername?: string | null;
  headers: Record<string, string>;
  method: string;
  payload: string;
  url: string;
}

export interface WebhookTestResult {
  body: string;
  error: string | null;
  statusCode: number;
  success: boolean;
}

export interface CustomWebhook {
  authPassword: string | null;
  authToken: string | null;
  authType: string;
  authUsername: string | null;
  enabled: boolean;
  headers: Record<string, string>;
  id: string;
  method: string;
  name: string;
  templateId: string | null;
  url: string;
}

/** Send a payload to a custom webhook. */
export async function sendWebhook(
  webhook: CustomWebhook,
  payload: string
): Promise<string> {
  return safeInvoke<string>("send_webhook", { webhook, payload }, { maxRetries: 1 });
}

/** Test a webhook configuration with a sample payload. */
export async function testWebhook(
  webhook: CustomWebhook
): Promise<WebhookTestResult> {
  return safeInvoke<WebhookTestResult>("test_webhook", { webhook }, { maxRetries: 1 });
}

// ─── Vault (Phase 3 — Credential Vault) ─────────────────────────────────

/** Set up the vault for the first time. Returns list of encrypted secret keys. */
export async function vaultSetup(masterPassword: string): Promise<string[]> {
  return safeInvoke<string[]>("vault_setup", { masterPassword }, { maxRetries: 1 });
}

/** Unlock the vault with the master password. Returns list of decrypted secret keys. */
export async function vaultUnlock(masterPassword: string): Promise<string[]> {
  return safeInvoke<string[]>("vault_unlock", { masterPassword }, { maxRetries: 1 });
}

/** Lock the vault. Wipes all secrets from memory. */
export async function vaultLock(): Promise<void> {
  return safeInvoke<void>("vault_lock");
}

/** Get the current vault status. */
export async function vaultStatus(): Promise<VaultStatusResponse> {
  return safeInvoke<VaultStatusResponse>("vault_status");
}

/** Get a specific decrypted secret value. Requires vault to be unlocked. */
export async function vaultGetSecret(key: string): Promise<string> {
  return safeInvoke<string>("vault_get_secret", { key });
}

/** Change the master password. Re-encrypts all secrets with the new key. */
export async function vaultChangeMasterPassword(
  oldPassword: string,
  newPassword: string
): Promise<void> {
  return safeInvoke<void>("vault_change_master_password", {
    oldPassword,
    newPassword,
  });
}

/** Reset the vault. Destroys all encrypted secrets. */
export async function vaultReset(): Promise<void> {
  return safeInvoke<void>("vault_reset");
}

/** Send a ticket to ServiceNow. */
export async function sendToServiceNow(
  instance: string,
  username: string,
  password: string,
  shortDescription: string,
  description: string,
  category?: string | null,
  callerId?: string | null
): Promise<string> {
  return safeInvoke<string>("send_to_servicenow", {
    instance,
    username,
    password,
    shortDescription,
    description,
    category: category || null,
    callerId: callerId || null,
  });
}

// ── Playbook Engine ──────────────────────────────────────────
import type {
  PlaybookDefinition,
  PlaybookResult,
  PlaybookSummary,
} from "@/features/playbook/types";

/** Execute a playbook by ID with optional variables. */
export async function playbookExecute(
  playbookId: string,
  variables?: Record<string, string>
): Promise<PlaybookResult> {
  return safeInvoke<PlaybookResult>("playbook_execute", {
    playbookId,
    variables: variables ?? null,
  });
}

/** List all available playbooks with summary info. */
export async function playbookList(): Promise<PlaybookSummary[]> {
  return safeInvoke<PlaybookSummary[]>("playbook_list");
}

/** Get a single playbook definition by ID. */
export async function playbookGet(
  playbookId: string
): Promise<PlaybookDefinition> {
  return safeInvoke<PlaybookDefinition>("playbook_get", { playbookId });
}

// ── Fleet Management ──────────────────────────────────────────
import type { FleetComputer } from "@/features/fleet/types";

/** List all computers in the fleet. */
export async function fleetGetComputers(): Promise<FleetComputer[]> {
  return safeInvoke<FleetComputer[]>("fleet_get_computers", undefined, { maxRetries: 1 });
}

/** Add a computer to the fleet. */
export async function fleetAddComputer(computer: FleetComputer): Promise<void> {
  return safeInvoke<void>("fleet_add_computer", { computer });
}

/** Remove a computer from the fleet. */
export async function fleetRemoveComputer(hostname: string): Promise<void> {
  return safeInvoke<void>("fleet_remove_computer", { hostname });
}

/** Update computer details (group, etc.) in the fleet. */
export async function fleetUpdateComputer(
  computer: FleetComputer
): Promise<void> {
  return safeInvoke<void>("fleet_update_computer", { computer });
}

/** Scan a computer in the fleet (status, type, hardware). */
export async function fleetScanComputer(
  hostname: string
): Promise<FleetComputer> {
  return safeInvoke<FleetComputer>("fleet_scan_computer", { hostname });
}

// --- Wave 8: Fleet Multi-PC Management ---

export interface FleetGroup {
  name: string;
  description: string;
  memberCount: number;
}

export interface FleetSummary {
  total: number;
  ready: number;
  offline: number;
  accessDenied: number;
  scanning: number;
  groups: number;
}

/** Get fleet computers grouped by group_name. */
export async function fleetGetGroups(): Promise<FleetGroup[]> {
  return safeInvoke<FleetGroup[]>("fleet_get_groups");
}

/** Run a batch command on multiple fleet computers. */
export async function fleetBatchCommand(
  hostnames: string[],
  commandId: string
): Promise<{ hostname: string; commandId: string; status: string; message: string }[]> {
  return safeInvoke("fleet_batch_command", { hostnames, commandId }, { maxRetries: 1 });
}

/** Get a fleet summary with counts by status. */
export async function fleetGetSummary(): Promise<FleetSummary> {
  return safeInvoke<FleetSummary>("fleet_get_summary", undefined, { maxRetries: 1 });
}

// ── Playbook Scheduler ──────────────────────────────────────────

export interface ScheduledJob {
  cronExpression: string;
  enabled: boolean;
  id: string;
  lastRun?: string | null;
  lastRunSuccess?: boolean | null;
  name: string;
  nextRun?: string | null;
  playbookId: string;
  targetHostname: string;
}

export interface SchedulerReportInfo {
  filename: string;
  jobName: string;
  playbookId: string;
  success: boolean;
  timestamp: string;
}

/** Get all scheduled runbook jobs. */
export async function schedulerGetJobs(): Promise<ScheduledJob[]> {
  return safeInvoke<ScheduledJob[]>("scheduler_get_jobs");
}

/** Add a new scheduled runbook job. */
export async function schedulerAddJob(
  name: string,
  playbookId: string,
  targetHostname: string,
  cronExpression: string
): Promise<void> {
  return safeInvoke<void>("scheduler_add_job", {
    name,
    playbookId,
    targetHostname,
    cronExpression,
  });
}

/** Remove a scheduled job by ID. */
export async function schedulerRemoveJob(id: string): Promise<void> {
  return safeInvoke<void>("scheduler_remove_job", { id });
}

/** Toggle a scheduled job (enabled/disabled). */
export async function schedulerToggleJob(
  id: string,
  enabled: boolean
): Promise<void> {
  return safeInvoke<void>("scheduler_toggle_job", { id, enabled });
}

/** Get all run reports. */
export async function schedulerGetReports(): Promise<SchedulerReportInfo[]> {
  return safeInvoke<SchedulerReportInfo[]>("scheduler_get_reports");
}

/** Get report details by file name. */
export async function schedulerGetReportDetails(
  filename: string
): Promise<PlaybookResult> {
  return safeInvoke<PlaybookResult>("scheduler_get_report_details", {
    filename,
  });
}

// ─── Rate Limit Info (Per-Command Rate Limiter) ────────────────

export interface RateLimitInfo {
  command: string;
  maxPerSec: number;
  currentRate: number;
  blocked: boolean;
}

/** Get current rate limit info for all tracked commands. */
export async function getRateLimits(): Promise<RateLimitInfo[]> {
  return safeInvoke<RateLimitInfo[]>("get_rate_limits");
}

// ─── Idle Session Lock ─────────────────────────────────────────

export interface IdleStatus {
  idle: boolean;
  locked: boolean;
  idleSecs: number;
  timeoutSecs: number;
}

/** Record user activity (call on any click/keypress). */
export async function idleTouch(): Promise<void> {
  return safeInvoke<void>("idle_touch");
}

/** Check current idle/lock status. */
export async function idleCheck(): Promise<IdleStatus> {
  return safeInvoke<IdleStatus>("idle_check");
}

/** Manually lock the session. */
export async function idleLock(): Promise<void> {
  return safeInvoke<void>("idle_lock");
}

/** Unlock the session by verifying PIN. */
export async function idleUnlock(pin: string): Promise<boolean> {
  return safeInvoke<boolean>("idle_unlock", { pin });
}

/** Reset PIN / Unlock via Windows OS Authentication. */
export async function idleUnlockWithOs(): Promise<boolean> {
  return safeInvoke<boolean>("idle_unlock_with_os");
}

/** Set idle timeout in seconds. */
export async function idleSetTimeout(secs: number): Promise<void> {
  return safeInvoke<void>("idle_set_timeout", { secs });
}

/** Set or change the unlock PIN. */
export async function idleSetPin(pin: string): Promise<void> {
  return safeInvoke<void>("idle_set_pin", { pin });
}

// ─── Compliance Engine ─────────────────────────────────────────

export interface ComplianceCheck {
  id: string;
  name: string;
  description: string;
  category: string;
  command: string;
  expectedValue: string;
  severity: string;
}

export interface ComplianceResult {
  checkId: string;
  name: string;
  passed: boolean;
  actualValue: string;
  expectedValue: string;
  severity: string;
  error: string | null;
}

export interface ComplianceReport {
  computerName: string;
  timestamp: string;
  totalChecks: number;
  passed: number;
  failed: number;
  results: ComplianceResult[];
}

/** List all default compliance checks. */
export async function complianceListChecks(): Promise<ComplianceCheck[]> {
  return safeInvoke<ComplianceCheck[]>("compliance_list_checks");
}

/** Run all compliance checks and return the report. */
export async function complianceRunAll(
  computerName?: string
): Promise<ComplianceReport> {
  return safeInvoke<ComplianceReport>("compliance_run_all", {
    computerName: computerName ?? null,
  });
}

/** Run compliance checks filtered by category. */
export async function complianceRunCategory(
  category: string,
  computerName?: string
): Promise<ComplianceReport> {
  return safeInvoke<ComplianceReport>("compliance_run_category", {
    category,
    computerName: computerName ?? null,
  });
}

// ─── KB Integration (Confluence/ServiceNow KB) ────────────────

export interface KbSearchQuery {
  query: string;
  provider: string;
  maxResults?: number;
  spaceKey?: string;
  category?: string;
}

export interface KbSearchResult {
  title: string;
  url: string;
  excerpt: string;
  source: string;
  score: number;
  id: string;
  updated: string;
}

export interface KbSearchResponse {
  results: KbSearchResult[];
  total: number;
  provider: string;
  query: string;
  error: string | null;
}

/** Search Confluence or ServiceNow Knowledge Base. */
export async function kbSearch(
  query: KbSearchQuery
): Promise<KbSearchResponse> {
  return safeInvoke<KbSearchResponse>("kb_search", { query });
}


// ════════════════════════════════════════════════════════════
// BatchOps Wrappers
// ════════════════════════════════════════════════════════════
export async function batchopsListJobs(): Promise<BatchJob[]> {
  return safeInvoke<BatchJob[]>('batchops_list_jobs');
}
export async function batchopsCreateJob(name: string, command: string, targets: string[]): Promise<BatchJob> {
  return safeInvoke<BatchJob>('batchops_create_job', { name, command, targets });
}
export async function batchopsRunJob(jobId: string): Promise<BatchJob> {
  return safeInvoke<BatchJob>('batchops_run_job', { jobId });
}
export async function batchopsRemoveJob(jobId: string): Promise<void> {
  return safeInvoke<void>('batchops_remove_job', { jobId });
}
export async function batchopsGetSummary(): Promise<BatchJobSummary> {
  return safeInvoke<BatchJobSummary>('batchops_get_summary');
}

// ════════════════════════════════════════════════════════════
// NetMon Wrappers
// ════════════════════════════════════════════════════════════
export async function netmonPing(target: string): Promise<NetMonSummary> {
  return safeInvoke<NetMonSummary>('netmon_ping', { target }, { maxRetries: 2 });
}
export async function netmonStartMonitoring(target: string): Promise<string> {
  return safeInvoke<string>('netmon_start_monitoring', { target });
}
export async function netmonGetSummary(): Promise<NetMonSummary> {
  return safeInvoke<NetMonSummary>('netmon_get_summary');
}
export async function netmonGetLatencyHistory(): Promise<NetworkLatencySample[]> {
  return safeInvoke<NetworkLatencySample[]>('netmon_get_latency_history');
}

// ════════════════════════════════════════════════════════════
// Escalation Wrappers
// ════════════════════════════════════════════════════════════
export async function escalationGetTickets(): Promise<EscalationTicket[]> {
  return safeInvoke<EscalationTicket[]>('escalation_get_tickets');
}
export async function escalationCreateTicket(title: string, description: string, targetPc: string, createdBy: string, level: string, tags: string[]): Promise<EscalationTicket> {
  return safeInvoke<EscalationTicket>('escalation_create_ticket', { title, description, targetPc, createdBy, level, tags });
}
export async function escalationUpdateStatus(ticketId: string, status: string, resolution: string): Promise<void> {
  return safeInvoke<void>('escalation_update_status', { ticketId, status, resolution });
}
export async function escalationAssignTicket(ticketId: string, assignedTo: string): Promise<void> {
  return safeInvoke<void>('escalation_assign_ticket', { ticketId, assignedTo });
}
export async function escalationGetSummary(): Promise<EscalationBoardSummary> {
  return safeInvoke<EscalationBoardSummary>('escalation_get_summary');
}

// ─── Agent Orchestrator Commands (Phase 6) ──────────────────────────────

import type {
  AgentDescriptor,
  CommandResult,
  OrchestratorStatus,
} from "@/types/agent";

/** Start a new agent orchestration session. Returns session ID. */
export async function orchestratorStartSession(): Promise<string> {
  return safeInvoke<string>("orchestrator_start_session", undefined, { maxRetries: 1 });
}

/** End the current session and terminate all agents. */
export async function orchestratorEndSession(): Promise<void> {
  return safeInvoke<void>("orchestrator_end_session");
}

/** Spawn a new agent of the given type with a TTL. */
export async function orchestratorSpawnAgent(
  agentType: string,
  ttlSeconds: number
): Promise<string> {
  return safeInvoke<string>("orchestrator_spawn_agent", {
    agentType,
    ttlSeconds,
  });
}

/** Terminate a specific agent by ID. */
export async function orchestratorTerminateAgent(
  agentId: string
): Promise<void> {
  return safeInvoke<void>("orchestrator_terminate_agent", { agentId });
}

/** Execute a command on an agent. */
export async function orchestratorExecuteCommand(
  agentId: string,
  commandId: string,
  args: Record<string, string>
): Promise<CommandResult> {
  return safeInvoke<CommandResult>("orchestrator_execute_command", {
    agentId,
    commandId,
    args,
  });
}

/** List all active agents. */
export async function orchestratorListAgents(): Promise<AgentDescriptor[]> {
  return safeInvoke<AgentDescriptor[]>("orchestrator_list_agents");
}

/** Get orchestrator status summary. */
export async function orchestratorStatus(): Promise<OrchestratorStatus> {
  return safeInvoke<OrchestratorStatus>("orchestrator_status", undefined, { maxRetries: 1 });
}

/** Set simulation mode. */
export async function orchestratorSetSimulation(
  enabled: boolean
): Promise<void> {
  return safeInvoke<void>("orchestrator_set_simulation", { enabled });
}

/** Get orchestrator Ed25519 public key (hex-encoded) for JIT credential verification. */
export async function orchestratorGetPublicKey(): Promise<string> {
  return safeInvoke<string>("orchestrator_get_public_key");
}

// ─── JSON Command Surface (Wave 6.3.3) ──────────────────────────────────────

export interface JsonCommandEnvelope {
  version: string;
  commandId: string;
  target: string;
  args: Record<string, string>;
  agentId: string;
  requestId: string;
}

export interface JsonCommandResponse {
  version: string;
  commandId: string;
  status: "success" | "error" | "rejected";
  output: string;
  error: string;
  durationMs: number;
  exitCode: number;
  requestId: string;
}

/** Send a versioned JSON command envelope to the headless command surface. */
export async function brokerRelayJsonCommand(
  envelope: JsonCommandEnvelope
): Promise<JsonCommandResponse> {
  return safeInvoke<JsonCommandResponse>("broker_relay_json_command", { envelope });
}

// ─── Device Identity Commands ───────────────────────────────────────────────

export interface DeviceIdentityInfo {
  deviceId: string;
  publicKey: string;
}

/** Get the persistent device identity (Ed25519 keypair stored via DPAPI). */
export async function deviceGetIdentity(): Promise<DeviceIdentityInfo> {
  return safeInvoke<DeviceIdentityInfo>("device_get_identity");
}

/** Get the device Ed25519 public key (hex-encoded). */
export async function deviceGetPublicKey(): Promise<string> {
  return safeInvoke<string>("device_get_public_key");
}

/** Sign an arbitrary string payload with the device Ed25519 key (mTLS attestation). */
export async function deviceSignData(data: string): Promise<string> {
  return safeInvoke<string>("device_sign_data", { data });
}

// ─── ETW Monitoring (Wave 6.4) ─────────────────────────────────────────

export interface EtwEvent {
  timestamp: number;
  eventId: number;
  providerName: string;
  message: string;
  severity: string;
}

export interface EtwSessionInfo {
  sessionName: string;
  active: boolean;
  startedAt: number;
  monitoredEventIds: number[];
  mode: string;
}

/** Start ETW monitoring for a list of Event IDs. */
export async function etwStartMonitoring(eventIds: number[]): Promise<string> {
  return safeInvoke<string>("etw_start_monitoring", { eventIds });
}

/** Start ETW monitoring for a named provider (whea, security, performance). */
export async function etwStartProvider(providerName: string): Promise<string> {
  return safeInvoke<string>("etw_start_provider", { providerName });
}

/** Stop the active ETW monitoring session. */
export async function etwStopMonitoring(): Promise<string> {
  return safeInvoke<string>("etw_stop_monitoring");
}

/** Get buffered ETW events, optionally filtered to the last N seconds. */
export async function etwGetEvents(sinceSeconds?: number): Promise<EtwEvent[]> {
  return safeInvoke<EtwEvent[]>("etw_get_events", { sinceSeconds: sinceSeconds ?? null });
}

/** Get current ETW session status. */
export async function etwSessionStatus(): Promise<EtwSessionInfo | null> {
  return safeInvoke<EtwSessionInfo | null>("etw_session_status");
}

// ─── Transaction Commands (Wave 6.5) ──────────────────────────────────────

export interface DryRunResult {
  command: string;
  wouldAffect: string[];
  rollbackPlan: string;
  estimatedImpact: string;
}

export interface TransactionRecord {
  id: string;
  command: string;
  target: string | null;
  status: "Pending" | "Committed" | "RolledBack" | { Failed: string };
  createdAt: number;
  committedAt: number | null;
  rollbackAvailable: boolean;
  backupPath: string | null;
}

export interface AtomicResult {
  transactionId: string;
  command: string;
  success: boolean;
  status: "Pending" | "Committed" | "RolledBack" | { Failed: string };
  output: string | null;
  durationMs: number;
  error: string | null;
}

/** Create a System Restore Point before destructive operations. */
export async function transactionCreateRestorePoint(description: string): Promise<string> {
  return safeInvoke<string>("transaction_create_restore_point", { description });
}

/** Preview what a command would do (dry-run). */
export async function transactionDryRun(command: string, args: Record<string, string>): Promise<DryRunResult> {
  return safeInvoke<DryRunResult>("transaction_dry_run", { command, args });
}

/** Begin a new transaction. */
export async function transactionBegin(command: string, target?: string): Promise<string> {
  return safeInvoke<string>("transaction_begin", { command, target: target ?? null });
}

/** Commit a transaction by ID. */
export async function transactionCommit(id: string): Promise<void> {
  return safeInvoke<void>("transaction_commit", { id });
}

/** Rollback a transaction by ID. */
export async function transactionRollback(id: string): Promise<string> {
  return safeInvoke<string>("transaction_rollback", { id });
}

/** List all transaction records. */
export async function transactionList(): Promise<TransactionRecord[]> {
  return safeInvoke<TransactionRecord[]>("transaction_list");
}

/** Set simulation mode for transaction management. */
export async function transactionSetSimulation(enabled: boolean): Promise<void> {
  return safeInvoke<void>("transaction_set_simulation", { enabled });
}

/** Preview (dry-run) an atomic command execution. */
export async function atomicPreview(command: string, args: Record<string, string>): Promise<DryRunResult> {
  return safeInvoke<DryRunResult>("atomic_preview", { command, args });
}

/** Execute a command atomically (begin → execute → commit/rollback). */
export async function atomicExecute(
  command: string,
  target: string | null,
  args: Record<string, string>,
  simMode: boolean,
): Promise<AtomicResult> {
  return safeInvoke<AtomicResult>("atomic_execute", { command, target, args, simMode });
}

// ─── KTM Registry Transaction Manager (Wave 6.5.1 + 6.5.2) ───

export interface KtmTransaction {
  id: string;
  description: string;
  registryKey: string;
  backupPath: string | null;
  status: "NotAttempted" | "Active" | "Committed" | "RolledBack" | "Failed";
  createdAt: number;
  committedAt: number | null;
  hasNativeHandle: boolean;
  restorePointSeq: number | null;
}

export interface KtmRegistryBackup {
  key: string;
  backupFile: string;
  timestamp: number;
  sizeBytes: number;
  succeeded: boolean;
}

export interface SystemRestorePoint {
  sequenceNumber: number;
  description: string;
  createdAt: number;
  rpType: string;
}

/** Create a System Restore Point via PowerShell Checkpoint-Computer. */
export async function ktmCreateRestorePoint(description: string): Promise<SystemRestorePoint> {
  return safeInvoke<SystemRestorePoint>("ktm_create_restore_point", { description });
}

/** Begin a KTM-managed transaction for a registry key. */
export async function ktmBeginTransaction(description: string, registryKey: string): Promise<string> {
  return safeInvoke<string>("ktm_begin_transaction", { description, registryKey });
}

/** Backup a registry key to a .hiv file before modification. */
export async function ktmBackupRegistryKey(key: string): Promise<KtmRegistryBackup> {
  return safeInvoke<KtmRegistryBackup>("ktm_backup_registry_key", { key });
}

/** Restore a registry key from a .hiv backup file. */
export async function ktmRestoreRegistryKey(key: string, backupFile: string): Promise<void> {
  return safeInvoke<void>("ktm_restore_registry_key", { key, backupFile });
}

/** Commit the active KTM transaction. */
export async function ktmCommitTransaction(id: string): Promise<void> {
  return safeInvoke<void>("ktm_commit_transaction", { id });
}

/** Rollback the active KTM transaction (restores from backup first). */
export async function ktmRollbackTransaction(id: string): Promise<void> {
  return safeInvoke<void>("ktm_rollback_transaction", { id });
}

/** List all KTM transaction records. */
export async function ktmListTransactions(): Promise<KtmTransaction[]> {
  return safeInvoke<KtmTransaction[]>("ktm_list_transactions");
}

/** List all System Restore Points created by ShiroScout. */
export async function ktmListRestorePoints(): Promise<SystemRestorePoint[]> {
  return safeInvoke<SystemRestorePoint[]>("ktm_list_restore_points");
}

/** Check if native KTM API is available on this system. */
export async function ktmIsAvailable(): Promise<boolean> {
  return safeInvoke<boolean>("ktm_is_available");
}

/** Enable/disable simulation mode for KTM operations. */
export async function ktmSetSimulation(enabled: boolean): Promise<void> {
  return safeInvoke<void>("ktm_set_simulation", { enabled });
}

/** Clear all KTM transaction records and close any active handle. */
export async function ktmClearTransactions(): Promise<void> {
  return safeInvoke<void>("ktm_clear_transactions");
}

/** Atomic registry operation: restore point → begin → backup → commit/rollback. */
export async function ktmAtomicRegistryOp(
  description: string,
  registryKey: string,
  operation: string,
  valueName: string | null,
  valueData: string | null,
): Promise<string> {
  return safeInvoke<string>("ktm_atomic_registry_op", { description, registryKey, operation, valueName, valueData });
}

// ════════════════════════════════════════════════════════════
// Target Host Resolution (Phase 17 — Unified Connection Layer)
// ════════════════════════════════════════════════════════════

/** Structured resolution returned by resolve_input Tauri command.
 * Matches Rust target_host::TargetResolution enum.
 */
export type TargetResolution =
  | { case: "local"; hostname: string }
  | { case: "needsWorkgroupCreds"; host: string; displayName: string }
  | { case: "needsDomainCreds"; host: string; domain: string; displayName: string }
  | { case: "unresolvable"; input: string; reason: string };

/** Resolve a single text input into a TargetResolution.
 * This is the primary entry point for the unified hostname field.
 * The frontend calls this on Enter, then renders the appropriate credential modal
 * if needs_auth is true, or proceeds directly for local targets.
 */
export async function resolveTargetInput(input: string): Promise<TargetResolution> {
  return safeInvoke<TargetResolution>("resolve_input", { input });
}

/** Execute a remote session against the resolved target.
 * Takes the resolution JSON and optional credentials from the frontend.
 * Returns session metadata JSON.
 */
export async function executeRemoteTarget(
  resolutionJson: string,
  username?: string,
  password?: string,
  domain?: string,
): Promise<Record<string, unknown>> {
  return safeInvoke<Record<string, unknown>>("execute_remote", {
    resolutionJson,
    username: username ?? null,
    password: password ?? null,
    domain: domain ?? null,
  });
}

/** Store resolved target credentials in the session for later use. */
export async function storeTargetCreds(
  resolutionJson: string,
  username?: string,
  password?: string,
  domain?: string,
): Promise<void> {
  return safeInvoke<void>("store_target_creds", {
    resolutionJson,
    username: username ?? null,
    password: password ?? null,
    domain: domain ?? null,
  });
}

/** Clear the current target session (logout / disconnect). */
export async function clearTargetCreds(): Promise<void> {
  return safeInvoke<void>("clear_target_creds");
}

/** Get the current target session status. */
export async function getTargetStatus(): Promise<Record<string, unknown>> {
  return safeInvoke<Record<string, unknown>>("get_target_status");
}
