// src/lib/bindings.ts
//
// AUTO-GENERATED TypeScript bindings from Rust IPC structs.
//
// Generated manually on 2026-06-06 because ts-rs v10 with the "format"
// feature has a transitive dependency conflict (swc_common / serde::__private).
// Once ts-rs v12+ stabilizes, run `cargo test generate_bindings` to replace
// this file with the auto-generated version.
//
// GitHub issue: [to be filed]
//
// DO NOT EDIT BY HAND unless the automated pipeline is broken.
// All types here mirror the Rust struct definitions exactly.

// ═══════════════════════════════════════════════════════════════
//  ps.rs
// ═══════════════════════════════════════════════════════════════

export interface PsResult {
  command: string;
  duration_ms: number;
  exit_code: number;
  stderr: string;
  stdout: string;
  success: boolean;
}

export interface PsError {
  command: string;
  message: string;
}

// ═══════════════════════════════════════════════════════════════
//  environment.rs
// ═══════════════════════════════════════════════════════════════

export type EnvType = "checking" | "domain" | "workgroup" | "azure";

export type SccmStatus = "checking" | "running" | "stopped" | "missing";

export type OnlineStatus = "checking" | "online" | "slow" | "offline";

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
  env_type: EnvType;
  latency_ms: number;
  network: NetworkInfo;
  online: OnlineStatus;
  sccm: SccmStatus;
}

// ═══════════════════════════════════════════════════════════════
//  history.rs
// ═══════════════════════════════════════════════════════════════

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

// ═══════════════════════════════════════════════════════════════
//  main.rs
// ═══════════════════════════════════════════════════════════════

export interface LogEntry {
  eventId?: number;
  level: string;
  message: string;
  source: string;
  timestamp: string;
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

export interface PortResult {
  Latency: number;
  Open: boolean;
  Port: number;
}

// ═══════════════════════════════════════════════════════════════
//  system.rs
// ═══════════════════════════════════════════════════════════════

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
  badge: string;
  label: string;
  variant: string;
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

export interface ServiceInfo {
  display: string;
  name: string;
  startup: string;
  status: string;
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

export interface EventLogEntry {
  eventId: number;
  id: number;
  level: string;
  message: string;
  provider: string;
  source: string;
  time: string;
}

export interface WorkstationFeatures {
  psRemotingEnabled: boolean;
  rdpEnabled: boolean;
  sccmInstalled: boolean;
  workstation: string;
}

export interface GpoResult {
  applied: boolean;
  details: string;
  name: string;
}

export interface WindowsUpdateInfo {
  category: string;
  date: string;
  installed: boolean;
  kb: string;
  title: string;
}

export interface InstalledSoftware {
  install_date: string;
  is64bit: boolean;
  name: string;
  publisher: string;
  quiet_uninstall_string: string;
  size_mb: number;
  uninstall_string: string;
  version: string;
}

// ═══════════════════════════════════════════════════════════════
//  llm.rs
// ═══════════════════════════════════════════════════════════════

export interface LlmMessage {
  content: string;
  role: string;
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

export interface DetectedLocalProvider {
  id: string;
  models: string[];
  name: string;
  reachable: boolean;
  url: string;
}

export interface LlmConnectionTestResult {
  error?: string;
  latencyMs: number;
  models: string[];
  providerId: string;
  reachable: boolean;
}

// ═══════════════════════════════════════════════════════════════
//  config.rs
// ═══════════════════════════════════════════════════════════════

export interface LlmProviderEntry {
  id: string;
  displayName: string;
  providerType: string;
  model?: string;
  baseUrl?: string;
  enabled: boolean;
  apiKeySet: boolean;
  category: string;
  isFallback: boolean;
  sortOrder: number;
}

export interface AppConfig {
  aiModel?: string;
  aiProvider?: string;
  autoAnalyze?: boolean;
  autoDetect?: boolean;
  latencyThreshold?: number;
  pingInterval?: number;
  recheckOnChange?: boolean;
  smtpServer?: string;
  smtpFrom?: string;
  smtpPort?: number;
  smtpUsername?: string;
  smtpPassword?: string;
  smtpUseTls?: boolean;
  smtpProvider?: string;
  smtpToAddr?: string;
  snowInstance?: string;
  textMuted?: string;
  textPrimary?: string;
  textSecondary?: string;
  llmProviders?: LlmProviderEntry[];
  llmPrimaryId?: string;
  llmFallbackEnabled?: boolean;
  llmFallbackTimeoutSecs?: number;
}

// ═══════════════════════════════════════════════════════════════
//  attestation.rs
// ═══════════════════════════════════════════════════════════════

export interface AttestResult {
  authorized: boolean;
  fingerprint: string;
  reason: string;
}

// ═══════════════════════════════════════════════════════════════
//  cmdlet_reference.rs
// ═══════════════════════════════════════════════════════════════

export interface CmdletQueryResult {
  cmdletName?: string;
  description?: string;
  fields_json?: string;
  ps_version_notes?: string;
  example_usage?: string;
}

// ═══════════════════════════════════════════════════════════════
//  AI Analysis (aiAnalyzeSession) — main.rs
// ═══════════════════════════════════════════════════════════════

export interface AiAnalysisResult {
  additional_context: string;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  error_codes: string[];
  remediation_steps: string[];
  root_cause_category: string;
  timestamp_first_failure: string | null;
}

// ═══════════════════════════════════════════════════════════════
//  System Info (getSystemInfo) — system.rs
// ═══════════════════════════════════════════════════════════════

export interface SystemInfo {
  osName: string;
  osVersion: string;
  osArch: string;
  osInstall: string;
  lastBoot: string;
  uptime: string;
  license: string;
  cpuName: string;
  cpuCores: number;
  cpuThreads: number;
  cpuBaseMHz: number;
  cpuMaxMHz: number;
  cpuUsePct: number;
  totalRAMGB: number;
  usedRAMGB: number;
  ramSpeed: number;
  ramSlots: number;
  gpuName: string;
  gpuVRAMMB: number;
  gpuDriver: string;
  ipv4: string;
  gateway: string;
  dns1: string;
  mac: string;
  fqdn: string;
  domain: string;
  manufacturer: string;
  model: string;
  serial: string;
  biosVer: string;
  biosDate: string;
}

// ═══════════════════════════════════════════════════════════════
//  SMART Data (getSmartData) — system.rs
// ═══════════════════════════════════════════════════════════════

export interface SmartData {
  ReadErrorsTotal?: number;
  WriteErrorsTotal?: number;
  Temperature?: number;
  Wear?: number;
  PowerOnHours?: number;
  StartStopCycleCount?: number;
  ReadLatencyMax?: number;
  WriteLatencyMax?: number;
}

// ═══════════════════════════════════════════════════════════════
//  App Diagnostics (runAppDiagPs) — system.rs
// ═══════════════════════════════════════════════════════════════

export interface AppDiagnostics {
  appLogs: string;
  sysLogs: string;
  netInfo: string;
  sysInfo: string;
}
