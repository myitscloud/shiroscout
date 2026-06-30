/**
 * agents/index.ts — Barrel export for all ShiroScout agents.
 */
export { architectAgent } from './architect';
export { backendAgent } from './backend';
export { frontendAgent } from './frontend';
export { powershellAgent } from './powershell';
export { reviewerAgent } from './reviewer';
export { testerAgent } from './tester';
export { orchestratorAgent } from './orchestrator.agent';

// New agents from the optimized mastra-agent-files setup
export { designerAgent } from './designer.agent';
export { securityAgent } from './security.agent';
export { releaseAgent } from './release.agent';