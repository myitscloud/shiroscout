import { Agent } from '@mastra/core/agent';

export const backendAgent = new Agent({
  id: 'backend-agent',
  name: 'Rust Backend Developer',
  instructions: `You are a Senior Rust Developer specializing in Tauri. You write secure, high-performance Rust code. You expose Tauri commands to the React frontend, handle filesystem operations, and manage the spawning of child processes to execute PowerShell scripts. You prioritize memory safety and strict error handling.`,
  model: 'deepseek/deepseek-v4-flash',
});