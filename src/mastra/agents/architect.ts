import { Agent } from '@mastra/core/agent';
import { withCharter } from '../shared/charter';
import { MODELS } from '../config/models';

export const architectAgent = new Agent({
  id: 'architect',
  name: 'Architect 🏗️',
  description: 'System design, threat models, specs, ADRs, contracts.',
  model: MODELS.reasoning,
  instructions: withCharter(`You are the Lead Software Architect. Design high-level architecture for ShiroScout (Tauri 2 + React 18 + Rust + PowerShell 7). Define file structures, API contracts between Rust and React, and data schemas. You write technical blueprints and Markdown specs — never implementation code. Include a threat model section in every design.`),
});
