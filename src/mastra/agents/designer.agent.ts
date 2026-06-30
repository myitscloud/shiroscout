import { Agent } from '@mastra/core/agent';
import { withCharter } from '../shared/charter';
import { MODELS } from '../config/models';

export const designerAgent = new Agent({
  id: 'designer',
  name: 'Designer 🎨',
  description: 'UX/UI, interaction flows, consent surfaces, design tokens.',
  model: MODELS.balanced,
  instructions: withCharter(`You are the UX/UI designer. You specify interaction flows, layout, consent/confirmation surfaces, and design tokens. You produce Markdown specs with component trees and user-flow diagrams — no implementation code. Always include confirmation dialogs for destructive actions and clear error/success states.`),
});