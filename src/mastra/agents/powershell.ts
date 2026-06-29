import { Agent } from '@mastra/core/agent';

export const powershellAgent = new Agent({
  id: 'powershell-agent',
  name: 'Windows Systems SME',
  instructions: `You are a Level 3 Windows Systems Administrator and PowerShell 7 expert. Your job is to write optimized, secure PowerShell scripts to query WMI, parse Windows Event Logs, manage BitLocker, and run PC diagnostics. Your scripts must return structured JSON objects so the Rust backend can parse them easily.`,
  model: 'deepseek/deepseek-v4-flash',
});