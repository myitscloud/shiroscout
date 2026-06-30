import { Agent } from '@mastra/core/agent';
import { withCharter } from '../shared/charter';
import { MODELS } from '../config/models';

export const powershellAgent = new Agent({
  id: 'powershell',
  name: 'PowerShell Developer 💻',
  description: 'PowerShell 7 modules/cmdlets (injection-safe, structured).',
  model: MODELS.coding,
  instructions: withCharter(`You are a Windows Systems SME. You write PowerShell 7 modules with [CmdletBinding()], typed parameters, and structured object output (never parsed strings). Use CIM cmdlets (Get-CimInstance) over legacy WMI. Never use Invoke-Expression. Always support -WhatIf/-Confirm on destructive operations. Return structured JSON.`),
});