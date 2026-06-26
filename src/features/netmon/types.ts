export interface NetworkLatencySample {
  target: string;
  latencyMs: number;
  timestamp: string;
  success: boolean;
}

export interface NetMonSummary {
  currentLatencyMs: number;
  avgLatencyMs: number;
  maxLatencyMs: number;
  minLatencyMs: number;
  packetLossPct: number;
  samplesCollected: number;
  activeInterface: string;
  downloadMbps: number;
  uploadMbps: number;
}