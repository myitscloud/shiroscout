export interface KpiMetrics {
  totalSessions: number;
  totalCommandsRun: number;
  totalFixesApplied: number;
  totalHealthScans: number;
  successRate: number;
  avgCommandsPerSession: number;
  sessionsToday: number;
  totalBatchJobs: number;
  ticketsResolved: number;
  ticketsOpen: number;
}