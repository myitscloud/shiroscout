export type FixLevel = "L1" | "L2" | "L3" | "L4";

export type ApproveState =
  | "pending"
  | "approved"
  | "denied"
  | "running"
  | "done"
  | "error";

export interface AiFinding {
  approveState: ApproveState;
  command: string;
  confidence: number;
  eventIds: number[];
  feedback?: "effective" | "ineffective" | null;
  id: string;
  level: FixLevel;
  result?: string;
  summary: string;
  title: string;
}

export interface ChatMessage {
  content: string;
  role: "user" | "assistant" | "system";
  ts: string;
}

export interface LogEntry {
  eventId: number;
  level: string;
  message: string;
  source: string;
  timestamp: string;
}

export interface ProviderUsage {
  costEstimate: number;
  latencyMs: number;
  providerId: string;
  providerName: string;
  timestamp: string;
  tokensIn: number;
  tokensOut: number;
}

export interface WatchConfig {
  enabled: boolean;
  intervalMinutes: number;
  lastRun: string | null;
}

export interface UploadedFile {
  content: string;
  name: string;
  size: number;
  type: "evtx" | "log" | "txt" | "csv";
}

export interface Conversation {
  id: string;
  label: string;
  messageCount: number;
  ts: string;
}

export interface LevelMeta {
  autoRun: boolean;
  bg: string;
  border: string;
  color: string;
  desc: string;
  label: string;
}
