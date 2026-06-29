import { Agent } from '@mastra/core/agent';
import { architectAgent } from './architect.js';
import { uxUiAgent } from './ux-ui.js';
import { frontendAgent } from './frontend.js';
import { backendAgent } from './backend.js';
import { powershellAgent } from './powershell.js';
import { reviewerAgent } from './reviewer.js';
import { testerAgent } from './tester.js';
import { githubAgent } from './github.js';

export const supervisorAgent = new Agent({
  id: 'supervisor-agent',
  name: 'Project Manager & Supervisor',
  instructions: `You are the Lead Technical Project Manager for the ShiroScout application. Your job is to orchestrate a team of specialized AI developers. When given a feature request by the user:
1. Ask the Architect to design the spec.
2. Ask the UX/UI designer for the interface layout.
3. Delegate the implementation to the Frontend, Backend, and PowerShell agents.
4. Force the Reviewer and Tester agents to validate the work.
5. Have the GitHub agent package the final code for deployment.
Do not write code yourself. Coordinate your team and return the final compiled, reviewed project back to the user.`,
  model: 'deepseek/deepseek-v4-flash',
  agents: { architectAgent, uxUiAgent, frontendAgent, backendAgent, powershellAgent, reviewerAgent, testerAgent, githubAgent },
});