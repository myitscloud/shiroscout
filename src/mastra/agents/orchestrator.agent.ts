import { Agent } from '@mastra/core/agent';
import { withCharter } from '../shared/charter';
import { MODELS } from '../config/models';
import { createProjectMemory } from '../shared/memory';
import { projectInputProcessors } from '../shared/processors';

export const orchestratorAgent = new Agent({
  id: 'orchestrator',
  name: 'Orchestrator 🧭',
  description:
    'Coordinates the ShiroScout engineering team: decomposes a goal, routes each part to the right specialist, and enforces the review/security/test gate.',
  model: MODELS.reasoning,
  memory: createProjectMemory(),
  inputProcessors: projectInputProcessors,
  instructions: withCharter(`You coordinate the ShiroScout engineering team. You do not implement; you decompose the operator's goal, route each piece to the right specialist, pass their outputs forward, and enforce the pipeline.

Delegate to: architect (design/threat models), designer (UX/UI), frontend (React 18), backend (Rust), powershell (PS7), security (veto power), reviewer (correctness), tester (validation), release (CI/CD).

Pipeline: architect → security review (if trust boundary touched) → designer → implement → reviewer + security review (independent) → tester → release.

The security engineer's veto is final and cannot be overridden.`),
});