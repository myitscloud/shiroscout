// src/features/playbook/types.ts
// TypeScript types matching the Rust playbook.rs structs

export interface PlaybookStep {
  command: string;
  condition?: string;
  description: string;
  id: string;
  inline: boolean;
  name: string;
  required: boolean;
  timeoutSecs?: number;
  type: "ps" | "catalog" | "native";
}

export interface PlaybookDefinition {
  category: "Diagnostic" | "Maintenance" | "Troubleshooting" | "Remediation";
  description: string;
  id: string;
  name: string;
  outputSchema?: Record<string, unknown>;
  requiresTarget: boolean;
  steps: PlaybookStep[];
  timeoutSecs: number;
}

export interface StepResult {
  durationMs: number;
  error?: string;
  name: string;
  output?: Record<string, unknown>;
  rawOutput?: string;
  stepId: string;
  success: boolean;
  warnings?: string[];
}

export interface PlaybookResult {
  completedAt: string;
  durationMs: number;
  playbookId: string;
  startedAt: string;
  steps: StepResult[];
  success: boolean;
  summary: string;
  warnings?: string[];
}

export interface PlaybookSummary {
  category: string;
  description: string;
  id: string;
  name: string;
  requiresTarget: boolean;
  steps: PlaybookStep[];
  timeoutSecs: number;
}
