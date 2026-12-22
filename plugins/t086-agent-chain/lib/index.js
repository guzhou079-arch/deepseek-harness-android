// Host entry for the t086 light/full agent chain plugin.
import { defineTool } from '@deepseek-ai/dsh-tools';
import { createController } from './controller.js';
import { DEFAULTS } from './chain.js';

export const name = 't086-agent-chain';
export const inject = ['tools'];

export function apply(ctx, config = {}) {
  const controller = createController({ ...DEFAULTS, ...config }, { defineTool });
  controller.apply(ctx);
}

export { createController } from './controller.js';
export {
  DEFAULTS,
  SECTION_NAME,
  buildLightNotice,
  classifyRoute,
  compactInstructions,
  projectLightAssembly,
  projectFullAssembly,
  summarizeAssembly,
} from './chain.js';
