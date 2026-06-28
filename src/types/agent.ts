// src/types/agent.ts
// TypeScript interfaces mirroring the Rust agent types (agent.rs + agent_orchestrator.rs)
// Wave 6.1 — Agent Orchestration Foundation

// ─── Agent Types ───────────────────────────────────────────────────────────

export type AgentType = 
  | "Diagnostic"
  | "Remediation"
  | "RemoteControl"
  | "LLM"
  | "Triage"
  | "RCA";

export type AgentStatus = 
  | "Spawning"
  | "Active"
  | "Expiring"
  | "Terminated"
  | "Error";

export type SimulationMode = "off" | "agents-only" | "full";

// ─── Intent Scope ──────────────────────────────────────────────────────────

export interface AllowedAction {
  commandId: string;
  description: string;
  requiresGate: boolean;
  minPermission: "ReadOnly" | "Maintenance" | "Destructive" | "Admin";
}

export interface IntentScope {
  name: string;
  allowedActions: AllowedAction[];
  allowRawPs: boolean;
}

// ─── Agent Descriptor ──────────────────────────────────────────────────────

export interface AgentDescriptor {
  agentId: string;
  agentType: string;
  status: string;
  intentScopeName: string;
  ttlSeconds: number;
  remainingTtl: number;
  issuedAt: number;
  commandCount: number;
  humanReadableType: string;
}

// ─── Command Messages ──────────────────────────────────────────────────────

export interface CommandRequest {
  commandId: string;
  args: Record<string, string>;
  requester: "operator" | "llm" | "orchestrator";
}

export interface CommandResult {
  commandId: string;
  success: boolean;
  output: string;
  error: string | null;
  durationMs: number;
  rollbackAvailable: boolean;
}

// ─── HITL Gate ─────────────────────────────────────────────────────────────

export interface GateRequest {
  requestId: string;
  agentId: string;
  commandId: string;
  commandArgs: Record<string, string>;
  riskLevel: "Low" | "Medium" | "High" | "Critical";
  rollbackPlan: string;
  expiresAt: number;
}

export interface GateDecision {
  requestId: string;
  approved: boolean;
  approvedBy: string | null;
  reason: string | null;
  decidedAt: number;
}

// ─── Audit ─────────────────────────────────────────────────────────────────

export interface AuditEntry {
  timestamp: string;
  agentId: string;
  sessionId: string;
  commandId: string;
  result: "Success" | "Failure" | "Blocked" | "RolledBack";
  durationMs: number;
  approvedBy: string | null;
}

// ─── Orchestrator Status ───────────────────────────────────────────────────

export interface OrchestratorStatus {
  sessionActive: boolean;
  agentCount: number;
  totalCommands: number;
  simulationMode: boolean;
  reclaimedAgents: number;
  auditEntryCount: number;
  /** Ed25519 public key (hex-encoded) for verifying JIT credential signatures */
  publicKey: string;
}

// ─── Simulation Config ─────────────────────────────────────────────────────

export interface SimulationConfig {
  mode: SimulationMode;
  scenario: string | null;
  agentRolesPath: string | null;
  mockEndpointScript: string | null;
}
