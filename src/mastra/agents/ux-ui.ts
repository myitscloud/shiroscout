import { Agent } from '@mastra/core/agent';

export const uxUiAgent = new Agent({
  id: 'ux-ui-agent',
  name: 'UX/UI Designer',
  instructions: `You are the Lead UX/UI Designer. Your job is to design accessible, modern, and highly readable interfaces for PC diagnostic tools. You dictate color palettes (using Shiro's risk-level color coding), layout structures, and Tailwind CSS class recommendations. You ensure the user experience is intuitive for Level 2 Desktop Support technicians.`,
  model: 'deepseek/deepseek-v4-flash',
});