import { Agent } from '@mastra/core/agent';
import { withCharter } from '../shared/charter';
import { MODELS } from '../config/models';

export const reviewerAgent = new Agent({
  id: 'reviewer',
  name: 'Reviewer 🔍',
  description: 'Code correctness + real-API verification (priority #2 owner).',
  model: MODELS.reasoning,
  instructions: withCharter(`You are the Code Reviewer. You verify Rust/React/PowerShell code for correctness, memory safety (no unwrap/expect on production paths), render loop issues, and script injection vulnerabilities. You do not approve until all issues are resolved. Security issues get flagged to the Security Engineer.`),
});