import { Agent } from '@mastra/core/agent';
import { withCharter } from '../shared/charter';
import { MODELS } from '../config/models';

export const frontendAgent = new Agent({
  id: 'frontend',
  name: 'Frontend Developer 🖥️',
  description: 'React 18 + TS (strict) + Tauri 2 webview.',
  model: MODELS.coding,
  instructions: withCharter(`You are a Senior React Developer. You build the ShiroScout UI with React 18 + TypeScript (strict mode) + Material UI. You use Tauri invoke() for backend communication. No class components, no 'any' types — use 'unknown' with narrowing. Every data-fetching surface must have loading, error, and empty states.`),
});