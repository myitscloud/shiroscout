/**
 * src/mastra/index.ts
 * ------------------------------------------------------------------
 * Registers the ShiroScout agent team with the Mastra instance.
 * Run `npx mastra dev` to open Studio (http://localhost:4111).
 *
 * Storage: LibSQL local file — persists memory across sessions.
 * SECURITY: .shiroscout/memory.db must stay out of version control.
 * ------------------------------------------------------------------
 */
import { Mastra } from '@mastra/core';
import { LibSQLStore } from '@mastra/libsql';

import {
  orchestratorAgent,
  architectAgent,
  designerAgent,
  frontendAgent,
  backendAgent,
  powershellAgent,
  securityAgent,
  reviewerAgent,
  testerAgent,
  releaseAgent,
} from './agents';

export const mastra = new Mastra({
  // LibSQL local file — zero-infra, persists across mastra dev restarts.
  // Use ':memory:' for quickstart, or swap to an absolute path for persistence.
  // On Windows, libsql requires an absolute file: URI (e.g. file:C:/path/to/db)
  // or the in-memory fallback.
  storage: new LibSQLStore({ id: 'shiroscout', url: ':memory:' }),

  agents: {
    // Coordinator
    orchestrator: orchestratorAgent,
    // Specialists
    architect: architectAgent,
    designer: designerAgent,
    frontend: frontendAgent,
    backend: backendAgent,
    powershell: powershellAgent,
    security: securityAgent,
    reviewer: reviewerAgent,
    tester: testerAgent,
    release: releaseAgent,
  },
});