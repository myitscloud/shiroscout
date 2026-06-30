/**
 * shared/processors.ts
 * ------------------------------------------------------------------
 * Per-run context control for the agentic loop.
 *
 * These complement Observational Memory:
 *   - OM keeps history small ACROSS turns.
 *   - These keep a single run's tool loop from ballooning WITHIN a turn.
 *
 * Import from @mastra/core/processors (v1.47+).
 * ------------------------------------------------------------------
 */
import { TokenLimiterProcessor, ToolCallFilter } from '@mastra/core/processors';

/**
 * Per-step input token budget. Set to fit your smallest-context model.
 * ~120k is comfortable for Claude. Drop to ~50k if routing through DeepSeek.
 */
export const CONTEXT_TOKEN_BUDGET = 120_000;

/**
 * Order matters: ToolCallFilter runs first, TokenLimiterProcessor last.
 */
export const projectInputProcessors = [
  new ToolCallFilter({ filterAfterToolSteps: 2 }),
  new TokenLimiterProcessor({ limit: CONTEXT_TOKEN_BUDGET }),
];