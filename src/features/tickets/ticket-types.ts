// ─── Ticket Types ─────────────────────────────────────────────

export type TicketStatus = "Draft" | "Sent" | "Failed" | "Skipped";
export type TicketPriority = "P1-Critical" | "P2-High" | "P3-Medium" | "P4-Low";
export type TicketDestination = "smtp" | "servicenow" | "jira";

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
  server: string;
  port: number;
  fromAddr: string;
  toAddr: string;
  encryption: import("@/lib/tauri-commands").SmtpEncryption;
  username: string;
  password: string;
}

export interface SnowConfig {
  instance: string;
  username: string;
  password: string;
  category?: string;
}

export interface JiraConfig {
  url: string;
  email: string;
  token: string;
  project: string;
}