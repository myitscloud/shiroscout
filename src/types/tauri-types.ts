// ─── ShiroScout TypeScript Types ───────────────────────────────────────────
// Properly typed interfaces for all Tauri command return types.
// Replace Record<string, unknown> blind casts with these.

// ─── System ────────────────────────────────────────────────────────────────

export interface SystemInfo {
  hostname: string;
  os: string;
  osVersion: string;
  manufacturer: string;
  model: string;
  processor: string;
  ram: string;
  architecture: string;
  domain: string;
  lastBoot: string;
  biosVersion: string;
  serialNumber: string;
  [key: string]: unknown;
}

export interface DiskInfo {
  deviceId: string;
  driveType: number;
  providerName: string | null;
  size: string;
  freeSpace: string;
  volumeName: string;
  fileSystem: string;
  percentFree: number;
  status: string;
}

// PascalCase raw response from PowerShell Get-StorageReliabilityCounter
export interface SmartDataRaw {
  Temperature: number | null;
  Wear: number | null;
  ReadErrorsTotal: number | null;
  WriteErrorsTotal: number | null;
  StartStopCycleCount: number | null;
  PowerOnHours: number | null;
  ReadLatencyMax: number | null;
  WriteLatencyMax: number | null;
}

// Frontend-friendly camelCase version (mapped from SmartDataRaw)
export interface SmartData {
  temperature: number | null;
  wear: number | null;
  readErrorsTotal: number | null;
  writeErrorsTotal: number | null;
  startStopCycleCount: number | null;
  powerOnHours: number | null;
  readLatencyMax: number | null;
  writeLatencyMax: number | null;
}

export interface ProcessInfo {
  name: string;
  processId: number;
  cpu: number;
  memoryMB: number;
  startTime: string;
  status: string;
  userName: string;
  description: string;
}

export interface ServiceInfo {
  name: string;
  displayName: string;
  status: string;
  startType: string;
  logOnAs: string;
  description: string;
}

// ─── Network ───────────────────────────────────────────────────────────────

export interface NetworkAdapter {
  name: string;
  index: number;
  ipAddress: string[];
  subnetMask: string[];
  defaultGateway: string[];
  dnsServers: string[];
  macAddress: string;
  dhcpEnabled: boolean;
  dhcpServer: string;
  speed: string;
  status: string;
  adapterType: string;
}

export interface NetworkConfig {
  adapters: NetworkAdapter[];
  dnsCache: string[];
  routingTable: string[];
  wifiProfiles: string[];
}

// ─── Event Logs ────────────────────────────────────────────────────────────

export interface EventLogEntry {
  id: number;
  level: string;
  provider: string;
  message: string;
  timeCreated: string;
  machineName: string;
  userId: string | null;
}

// ─── Users ─────────────────────────────────────────────────────────────────

export interface UserInfo {
  samAccountName: string;
  displayName: string;
  userPrincipalName: string;
  enabled: boolean;
  lockedOut: boolean;
  lastLogon: string;
  passwordLastSet: string;
  passwordExpired: boolean;
  distinguishedName: string;
  memberOf: string[];
  department: string;
  title: string;
}

// ─── Registry ──────────────────────────────────────────────────────────────

export interface RegistryEntry {
  name: string;
  type: string;
  value: string;
  path: string;
}

// ─── SCCM ──────────────────────────────────────────────────────────────────

export interface SccmUpdate {
  name: string;
  description: string;
  severity: string;
  postedDate: string;
  deadline: string;
  isRequired: boolean;
  isDownloaded: boolean;
  isInstalled: boolean;
  kbArticle: string;
  category: string;
}

export interface SccmAction {
  name: string;
  actionId: string;
  description: string;
  lastRun: string;
  status: string;
}

// ─── Diagnostics ───────────────────────────────────────────────────────────

export interface DiagnosticEvent {
  id: number;
  level: string;
  time: string;
  source: string;
  message: string;
  machine: string;
  userId: string | null;
  category: string;
  severity: number;
}

export interface DiagnosticResult {
  events: DiagnosticEvent[];
  summary: string;
  recommendations: string[];
  triageScore: number;
}

// ─── Fix History ───────────────────────────────────────────────────────────

export interface FixHistoryEntry {
  id: number;
  timestamp: string;
  command: string;
  target: string;
  status: string;
  result: string;
  category: string;
  severity: string;
}

// ─── Environment ───────────────────────────────────────────────────────────

export interface EnvironmentInfo {
  envType: "workgroup" | "domain";
  isElevated: boolean;
  osVersion: string;
  psVersion: string;
  sccm: "missing" | "stopped" | "running";
  domainName: string | null;
  computerName: string;
}

// ─── Ticket / Integration ──────────────────────────────────────────────────

export interface TicketConfig {
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpFrom: string;
  smtpTo: string;
  servicenowUrl: string;
  servicenowUser: string;
  jiraUrl: string;
  jiraUser: string;
  jiraProject: string;
}

export interface WebhookConfig {
  id: string;
  name: string;
  url: string;
  method: "GET" | "POST" | "PUT" | "PATCH";
  headers: Record<string, string>;
  bodyTemplate: string;
  enabled: boolean;
}

// ─── AI / LLM ──────────────────────────────────────────────────────────────

export interface LlmProviderConfig {
  provider: string;
  apiKey: string;
  model: string;
  baseUrl: string;
  enabled: boolean;
  isFallback: boolean;
  timeout: number;
}

export interface AiAnalysisResult {
  summary: string;
  severity: "L1" | "L2" | "L3" | "L4";
  category: string;
  recommendations: string[];
  fixCommands: string[];
  confidence: number;
}

// ─── Update Checker ────────────────────────────────────────────────────────

export interface UpdateInfo {
  available: boolean;
  version: string;
  releaseDate: string;
  releaseNotes: string;
  downloadUrl: string;
}
