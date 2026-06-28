// src/features/etw-monitor/types.ts
// Wave 6.4 — ETW Monitoring types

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

/** Known ETW providers */
export const ETW_PROVIDERS = [
  { id: "whea", label: "WHEA (Hardware Errors)", eventIdCount: 20 },
  { id: "security", label: "Security Auditing", eventIdCount: 24 },
  { id: "performance", label: "Performance Tracing", eventIdCount: 5 },
] as const;

/** Human-readable severity label */
export const SEVERITY_LABELS: Record<string, string> = {
  Security: "🔒 Security",
  Hardware: "⚙️ Hardware",
  Performance: "📊 Performance",
  Info: "ℹ️ Info",
  Critical: "🔴 Critical",
  Warning: "⚠️ Warning",
  Error: "❌ Error",
};
