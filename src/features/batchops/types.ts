export interface BatchTarget {
  hostname: string;
  status: "pending" | "running" | "success" | "error" | "timeout";
  output: string;
  error: string;
  durationMs: number;
}

export interface BatchJob {
  id: string;
  name: string;
  command: string;
  targets: BatchTarget[];
  createdAt: string;
  status: "pending" | "running" | "completed" | "partial" | "failed";
  completedCount: number;
  totalCount: number;
}

export interface BatchJobSummary {
  totalJobs: number;
  activeJobs: number;
  totalTargets: number;
}