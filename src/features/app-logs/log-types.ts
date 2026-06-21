// ─── Log Types ────────────────────────────────────────────────

export interface LogEntry {
  eventId: number;
  level: "Error" | "Warning" | "Information";
  message: string;
  source: string;
  time: string;
}
