// Telemetry Noise Filter Types
// Mirror of the Rust noise_filter::Bundle, Finding, Summary, etc.

export interface TelemetryEvent {
  ts: string;
  provider: string;
  channel: string;
  id: number;
  level: string;
  levelValue: number;
  machine: string;
  category: string;
  alwaysKeep: boolean;
  message: string;
  data: Record<string, string>;
}

export interface TelemetryFinding {
  rank: number;
  signature: string;
  category: string;
  severity: string;
  provider: string;
  channel: string;
  eventId: number;
  count: number;
  firstUtc: string;
  lastUtc: string;
  score: number;
  novelVsBaseline: boolean;
  representativeMessage: string;
  keyFields: Record<string, string>;
}

export interface TelemetryBreadcrumb {
  category: string;
  severity: string;
  provider: string;
  eventId: number;
  count: number;
  score: number;
}

export interface TelemetrySummary {
  eventsConsidered: number;
  distinctSignatures: number;
  findingsReturned: number;
  droppedByBaseline: number;
  droppedByThreshold: number;
  droppedByBudget: number;
  tokenBudget: number;
  estTokensUsed: number;
  baselineUsed: boolean;
}

export interface TelemetryBundle {
  schemaVersion: string;
  generatedUtc: string;
  summary: TelemetrySummary;
  findings: TelemetryFinding[];
  notableTrimmed: TelemetryBreadcrumb[];
  droppedByBaselineCategory: Record<string, number>;
  droppedByBudgetCategory: Record<string, number>;
}

export interface NoiseFilterOptions {
  weights: {
    severity: number;
    category: number;
    novelty: number;
    recency: number;
    focus: number;
  };
  categoryWeights: Record<string, number>;
  severityWeights: Record<string, number>;
  defaults: {
    tokenBudget: number;
    maxFindings: number;
    scoreThreshold: number;
  };
}

export interface TelemetryTabState {
  ndjsonInput: string;
  baselineInput: string;
  tokenBudget: number;
  maxFindings: number;
  scoreThreshold: number;
  bundle: TelemetryBundle | null;
  isLoading: boolean;
  error: string | null;
  activeTab: "input" | "results" | "baseline";
}