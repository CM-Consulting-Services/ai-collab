import type { PromptTemplate, PromptContext, RenderedPrompt } from './types.js';

/**
 * Render a prompt template with the given context to produce a model-ready prompt.
 *
 * This is a pure, synchronous function. It:
 * 1. Copies the template's static system message
 * 2. Calls the template's user function with the provided context
 * 3. Populates metadata from template fields
 * 4. Validates that both system and user messages are non-empty
 *
 * @param template - The prompt template to render
 * @param context - The context to pass to the template's user function
 * @returns A RenderedPrompt ready for model dispatch
 * @throws Error if the rendered system or user message is empty
 */
export function renderPrompt(
  template: PromptTemplate,
  context: PromptContext
): RenderedPrompt {
  const system = template.system;
  const user = template.user(context);

  if (!system || system.trim().length === 0) {
    throw new Error(
      `renderPrompt: system message is empty for template "${template.id}" v${template.version}`
    );
  }

  if (!user || user.trim().length === 0) {
    throw new Error(
      `renderPrompt: user message is empty for template "${template.id}" v${template.version}`
    );
  }

  return {
    system,
    user,
    metadata: {
      templateId: template.id,
      templateVersion: template.version,
      artifactType: template.artifactType,
    },
  };
}
