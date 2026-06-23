// ─── Ticket Types ─────────────────────────────────────────────

export type TicketStatus = "Draft" | "Sent" | "Failed" | "Skipped";
export type TicketPriority = "P1-Critical" | "P2-High" | "P3-Medium" | "P4-Low";
export type TicketDestination = "smtp" | "servicenow" | "jira" | "webhook";

export interface Ticket {
  aiFindings: number;
  body: string;
  createdAt: string;
  fixes: string[];
  id: string;
  machine: string;
  priority: TicketPriority;
  sentAt?: string;
  status: TicketStatus;
  subject: string;
  technician: string;
}

export interface SmtpConfig {
  encryption: import("@/lib/tauri-commands").SmtpEncryption;
  fromAddr: string;
  password: string;
  port: number;
  server: string;
  toAddr: string;
  username: string;
}

export interface SnowConfig {
  category?: string;
  instance: string;
  password: string;
  username: string;
}

export interface JiraConfig {
  email: string;
  project: string;
  token: string;
  url: string;
}
