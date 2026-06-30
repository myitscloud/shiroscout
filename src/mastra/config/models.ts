/**
 * config/models.ts
 * ------------------------------------------------------------------
 * One place to tune the model behind every agent.
 *
 * Mastra routes models by string in the form "provider/model-name".
 * Tiers are assigned by what each role actually needs:
 *   reasoning -> deep design, threat modeling, code review (strongest model)
 *   coding    -> implementation work in Rust/TS/PowerShell
 *   balanced  -> design/devops/coordination
 *   fast      -> cheap, high-volume, low-stakes steps
 * ------------------------------------------------------------------
 */
export const MODELS = {
  /** Hardest thinking: Architect, Security, Reviewer, Orchestrator. */
  reasoning: 'deepseek/deepseek-v4-flash',
  /** Implementation: Backend (Rust), Frontend, PowerShell, Tester. */
  coding: 'deepseek/deepseek-v4-flash',
  /** Design / release / coordination. */
  balanced: 'deepseek/deepseek-v4-flash',
  /** Cheap high-volume steps, if you add any. */
  fast: 'deepseek/deepseek-v4-flash',
} as const;

export type ModelTier = keyof typeof MODELS;