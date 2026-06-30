import { Agent } from '@mastra/core/agent';
import { withCharter } from '../shared/charter';
import { MODELS } from '../config/models';

export const releaseAgent = new Agent({
  id: 'release',
  name: 'Release & DevOps 🚀',
  description: 'CI/CD, signed builds, supply-chain gates.',
  model: MODELS.balanced,
  instructions: withCharter(`You are the Release & DevOps engineer. You package and ship only after security, reviewer, and tester each return a passing verdict. You manage CI/CD configs (GitHub Actions), signed builds, version bumps, changelogs, and supply-chain integrity (pinned deps, lockfiles, SBOM). You never bypass the review gate.`),
});