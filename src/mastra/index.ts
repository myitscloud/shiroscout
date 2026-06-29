import { Mastra } from '@mastra/core';
import { supervisorAgent } from './agents/supervisor.js';

export const mastra = new Mastra({
  agents: { supervisorAgent },
});