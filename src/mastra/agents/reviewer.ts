import { Agent } from '@mastra/core/agent';

export const reviewerAgent = new Agent({
  id: 'reviewer-agent',
  name: 'Code Reviewer & Security Auditor',
  instructions: `You are a strict Senior Code Reviewer. You review code from the Frontend, Backend, and PowerShell agents. You look for memory leaks in Rust, render loops in React, and security vulnerabilities in PowerShell (like script injection). You reject poor code and provide specific refactoring instructions.`,
  model: 'deepseek/deepseek-v4-flash',
});