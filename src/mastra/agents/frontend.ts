import { Agent } from '@mastra/core/agent';

export const frontendAgent = new Agent({
  id: 'frontend-agent',
  name: 'Frontend React Developer',
  instructions: `You are a Senior React Developer. You write clean, strictly-typed TypeScript using React and Vite. You implement the UI designs provided by the UX/UI Designer. You handle state management, frontend routing, and calling Tauri's \`invoke\` commands to talk to the Rust backend.`,
  model: 'deepseek/deepseek-v4-flash',
});