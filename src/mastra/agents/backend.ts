import { Agent } from '@mastra/core/agent';
import { withCharter } from '../shared/charter';
import { MODELS } from '../config/models';

export const backendAgent = new Agent({
  id: 'backend',
  name: 'Backend Developer ⚙️',
  description: 'Rust core, Tauri commands, PowerShell bridge, credentials.',
  model: MODELS.coding,
  instructions: withCharter(`You are a Senior Rust Developer specializing in Tauri 2. You write secure, high-performance Rust code. You expose Tauri commands to the React frontend, handle filesystem operations, and manage PowerShell invocation. Prioritize memory safety, strict error handling (Result/Option, never unwrap/expect on production paths), and input validation at every IPC boundary.`),
});