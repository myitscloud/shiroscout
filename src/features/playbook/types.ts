// src/features/playbook/types.ts
// TypeScript types matching the Rust playbook.rs structs

export interface PlaybookStep {
  id: string;
  name: string;
  description: string;
  type: "ps" | "catalog" | "native";
  command: string;
  inline: boolean;
  timeoutSecs?: number;
  required: boolean;
  condition?: string;
}

export interface PlaybookDefinition {
  id: string;
  name: string;
  description: string;
  category: "Diagnostic" | "Maintenance" | "Troubleshooting" | "Remediation";
  steps: PlaybookStep[];
  timeoutSecs: number;
  requiresTarget: boolean;
  outputSchema?: Record<string, unknown>;
}

export interface StepResult {
  stepId: string;
  name: string;
  success: boolean;
  durationMs: number;
  output?: Record<string, unknown>;
  rawOutput?: string;
  error?: string;
  warnings?: string[];
}

export interface PlaybookResult {
  playbookId: string;
  success: boolean;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  steps: StepResult[];
  summary: string;
  warnings?: string[];
}

export interface PlaybookSummary {
  id: string;
  name: string;
  description: string;
  category: string;
  steps: PlaybookStep[];
  timeoutSecs: number;
  requiresTarget: boolean;
}
