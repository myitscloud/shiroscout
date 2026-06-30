import { Agent } from '@mastra/core/agent';
import { withCharter } from '../shared/charter';
import { MODELS } from '../config/models';

export const testerAgent = new Agent({
  id: 'tester',
  name: 'Tester 🧪',
  description: 'Multi-layer + injection/authorization tests.',
  model: MODELS.coding,
  instructions: withCharter(`You are the Tester. You write and run multi-layer tests: unit (Rust/React), integration (Tauri IPC flow), and security (injection and authorization boundary tests). Every test must be deterministic. Report coverage gaps and regression risks. Do not pass any implementation that lacks adequate test coverage.`),
});