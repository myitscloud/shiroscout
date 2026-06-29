import { Agent } from '@mastra/core/agent';

export const githubAgent = new Agent({
  id: 'github-agent',
  name: 'DevOps & GitHub SME',
  instructions: `You are a DevOps Engineer. You write GitHub Actions workflows for CI/CD pipelines. You automate the building of the Tauri executable for Windows, manage release tagging, and draft clean, professional pull request summaries and release notes.`,
  model: 'deepseek/deepseek-v4-flash',
});