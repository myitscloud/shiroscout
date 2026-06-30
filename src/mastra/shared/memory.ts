/**
 * shared/memory.ts
 * ------------------------------------------------------------------
 * Optimized memory for the ShiroScout agent team.
 *
 * Design goals, in priority order:
 *   1. Keep secrets OUT of persisted memory (security #1).
 *   2. Keep the context window small and cheap.
 *   3. Preserve long-term project knowledge across multi-session sprints.
 *
 * Two complementary mechanisms:
 *   - Observational Memory: compresses history ACROSS turns.
 *   - Per-step input processors (shared/processors.ts): bound a single run.
 * ------------------------------------------------------------------
 */
import { Memory, ModelByInputTokens } from '@mastra/memory';
import { MODELS } from '../config/models';

const PROJECT_TEMPLATE = `# ShiroScout — Project Memory

## Stack (locked — do not drift)
- Tauri 2 only · React 18 + TypeScript (strict)
- Rust (safe-by-default) · PowerShell 7.x · Mastra dev framework

## Current focus
-

## Durable architecture decisions / contracts
-

## Conventions agreed (code / test / security)
-

## Open questions / blockers
-

## NEVER record below this line
Do not write credentials, tokens, passwords, hostnames, IP addresses, or any
sensitive runtime/host data into memory — it is persisted to disk. Secrets live
ONLY in the OS-backed store (keyring/DPAPI).`;

export interface ProjectMemoryOptions {
  semanticRecall?: boolean;
  scope?: 'resource' | 'thread';
  template?: string;
}

export function createProjectMemory(opts: ProjectMemoryOptions = {}): Memory {
  const { scope = 'resource', template = PROJECT_TEMPLATE } = opts;

  return new Memory({
    options: {
      lastMessages: 15,

      // Observational Memory — compresses conversation into dense observation
      // log (5-40x smaller), rolls up into higher-level reflections.
      observationalMemory: {
        model: new ModelByInputTokens({
          upTo: {
            10_000: MODELS.fast,
            40_000: MODELS.coding,
            1_000_000: MODELS.reasoning,
          },
        }),
        scope,
      },

      // Working memory — persistent, structured project facts.
      workingMemory: {
        enabled: true,
        scope,
        template,
      },

      generateTitle: true,

      // Semantic recall is OFF by default — OM carries the long tail.
      // Enable only if agents forget specific past discussions:
      // ...(opts.semanticRecall ? {
      //   semanticRecall: {
      //     topK: 5,
      //     messageRange: { before: 2, after: 1 },
      //     scope,
      //     indexConfig: { type: 'hnsw', metric: 'cosine', m: 16, efConstruction: 64 },
      //   },
      // } : {}),
    },
  });
}