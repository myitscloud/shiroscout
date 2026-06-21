// ─── ShiroScout TypeScript Types ───────────────────────────────────────────
// Properly typed interfaces for all Tauri command return types.
// Replace Record<string, unknown> blind casts with these.

// ─── System ────────────────────────────────────────────────────────────────

export interface SystemInfo {
  architecture: string;
  biosVersion: string;
  domain: string;
  hostname: string;
  lastBoot: string;
  manufacturer: string;
  model: string;
  os: string;
  osVersion: string;
  processor: string;
  ram: string;
  serialNumber: string;
  [key: string]: unknown;
}

export interface DiskInfo {
  deviceId: string;
  driveType: number;
  fileSystem: string;
  freeSpace: string;
  percentFree: number;
  providerName: string | null;
  size: string;
  status: string;
  volumeName: string;
}

// PascalCase raw response from PowerShell Get-StorageReliabilityCounter
export interface SmartDataRaw {
  PowerOnHours: number | null;
  ReadErrorsTotal: number | null;
  ReadLatencyMax: number | null;
  StartStopCycleCount: number | null;
  Temperature: number | null;
  Wear: number | null;
  WriteErrorsTotal: number | null;
  WriteLatencyMax: number | null;
}

// Frontend-friendly camelCase version (mapped from SmartDataRaw)
export interface SmartData {
  powerOnHours: number | null;
  readErrorsTotal: number | null;
  readLatencyMax: number | null;
  startStopCycleCount: number | null;
  temperature: number | null;
  wear: number | null;
  writeErrorsTotal: number | null;
  writeLatencyMax: number | null;
}

export interface ProcessInfo {
  cpu: number;
  description: string;
  memoryMB: number;
  name: string;
  processId: number;
  startTime: string;
  status: string;
  userName: string;
}

export interface ServiceInfo {
  description: string;
  displayName: string;
  logOnAs: string;
  name: string;
  startType: string;
  status: string;
}

// ─── Network ───────────────────────────────────────────────────────────────

export interface NetworkAdapter {
  adapterType: string;
  defaultGateway: string[];
  dhcpEnabled: boolean;
  dhcpServer: string;
  dnsServers: string[];
  index: number;
  ipAddress: string[];
  macAddress: string;
  name: string;
  speed: string;
  status: string;
  subnetMask: string[];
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
  machineName: string;
  message: string;
  provider: string;
  timeCreated: string;
  userId: string | null;
}

// ─── Users ─────────────────────────────────────────────────────────────────

export interface UserInfo {
  department: string;
  displayName: string;
  distinguishedName: string;
  enabled: boolean;
  lastLogon: string;
  lockedOut: boolean;
  memberOf: string[];
  passwordExpired: boolean;
  passwordLastSet: string;
  samAccountName: string;
  title: string;
  userPrincipalName: string;
}

// ─── Registry ──────────────────────────────────────────────────────────────

export interface RegistryEntry {
  name: string;
  path: string;
  type: string;
  value: string;
}

// ─── SCCM ──────────────────────────────────────────────────────────────────

export interface SccmUpdate {
  category: string;
  deadline: string;
  description: string;
  isDownloaded: boolean;
  isInstalled: boolean;
  isRequired: boolean;
  kbArticle: string;
  name: string;
  postedDate: string;
  severity: string;
}

export interface SccmAction {
  actionId: string;
  description: string;
  lastRun: string;
  name: string;
  status: string;
}

// ─── Diagnostics ───────────────────────────────────────────────────────────

export interface DiagnosticEvent {
  category: string;
  id: number;
  level: string;
  machine: string;
  message: string;
  severity: number;
  source: string;
  time: string;
  userId: string | null;
}

export interface DiagnosticResult {
  events: DiagnosticEvent[];
  recommendations: string[];
  summary: string;
  triageScore: number;
}

// ─── Fix History ───────────────────────────────────────────────────────────

export interface FixHistoryEntry {
  category: string;
  command: string;
  id: number;
  result: string;
  severity: string;
  status: string;
  target: string;
  timestamp: string;
}

// ─── Environment ───────────────────────────────────────────────────────────

export interface EnvironmentInfo {
  computerName: string;
  domainName: string | null;
  envType: "workgroup" | "domain";
  isElevated: boolean;
  osVersion: string;
  psVersion: string;
  sccm: "missing" | "stopped" | "running";
}

// ─── Ticket / Integration ──────────────────────────────────────────────────

export interface TicketConfig {
  jiraProject: string;
  jiraUrl: string;
  jiraUser: string;
  servicenowUrl: string;
  servicenowUser: string;
  smtpFrom: string;
  smtpHost: string;
  smtpPort: number;
  smtpTo: string;
  smtpUser: string;
}

export interface WebhookConfig {
  bodyTemplate: string;
  enabled: boolean;
  headers: Record<string, string>;
  id: string;
  method: "GET" | "POST" | "PUT" | "PATCH";
  name: string;
  url: string;
}

// ─── AI / LLM ──────────────────────────────────────────────────────────────

export interface LlmProviderConfig {
  apiKey: string;
  baseUrl: string;
  enabled: boolean;
  isFallback: boolean;
  model: string;
  provider: string;
  timeout: number;
}

export interface AiAnalysisResult {
  category: string;
  confidence: number;
  fixCommands: string[];
  recommendations: string[];
  severity: "L1" | "L2" | "L3" | "L4";
  summary: string;
}

// ─── Update Checker ────────────────────────────────────────────────────────

export interface UpdateInfo {
  available: boolean;
  downloadUrl: string;
  releaseDate: string;
  releaseNotes: string;
  version: string;
}
