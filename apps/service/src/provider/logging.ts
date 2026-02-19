// apps/service/src/provider/logging.ts
import { createHash } from 'node:crypto';
import type { ModelProvider, ModelConfig, ProviderResult, RenderedPrompt } from './types.js';
import { ProviderError } from './types.js';
import type { Logger } from '../service/types.js';
import { noopLogger } from '../service/types.js';

/**
 * Computes a truncated SHA-256 hash of prompt content for logging.
 * Returns first 16 hex characters. Does not include metadata in hash.
 *
 * Purpose: Allow log correlation of provider calls to prompts without
 * exposing prompt content in logs (SR-7.1, 09-observability.md Section 8).
 */
export function hashPrompt(prompt: RenderedPrompt): string {
  const content = prompt.system + '\n' + prompt.user;
  return createHash('sha256').update(content).digest('hex').slice(0, 16);
}

/**
 * Decorator that wraps a ModelProvider to log all interactions.
 *
 * Logged on success:
 * - prompt hash (not content)
 * - model ref (vendor + name)
 * - token counts (inputTokens, outputTokens)
 * - latency (latencyMs)
 * - content length (not content)
 * - event: 'provider.generate.success'
 *
 * Logged on failure:
 * - prompt hash (not content)
 * - error category
 * - retryable flag
 * - provider ref (if available on error)
 * - event: 'provider.generate.failure'
 *
 * Not logged (by design):
 * - Prompt content (system message, user message)
 * - Model response content
 * - Vendor SDK error messages
 *
 * Implements ModelProvider so it can be used as a drop-in replacement.
 * The inner provider's behavior is preserved exactly: same return value
 * on success, same thrown ProviderError on failure.
 */
export class LoggingModelProvider implements ModelProvider {
  private readonly inner: ModelProvider;
  private readonly log: Logger;

  constructor(inner: ModelProvider, logger?: Logger) {
    this.inner = inner;
    this.log = logger ?? noopLogger;
  }

  async generate(prompt: RenderedPrompt, config: ModelConfig): Promise<ProviderResult<string>> {
    const promptHash = hashPrompt(prompt);

    try {
      const result = await this.inner.generate(prompt, config);

      this.log.info(
        {
          event: 'provider.generate.success',
          promptHash,
          model: { vendor: result.model.vendor, name: result.model.name },
          inputTokens: result.usage.inputTokens,
          outputTokens: result.usage.outputTokens,
          latencyMs: result.usage.latencyMs,
          contentLength: result.content.length,
        },
        'Provider generation succeeded',
      );

      return result;
    } catch (error: unknown) {
      if (error instanceof ProviderError) {
        this.log.error(
          {
            event: 'provider.generate.failure',
            promptHash,
            errorCategory: error.category,
            retryable: error.retryable,
            provider: error.provider
              ? { vendor: error.provider.vendor, name: error.provider.name }
              : undefined,
          },
          'Provider generation failed',
        );
      } else {
        this.log.error(
          {
            event: 'provider.generate.failure',
            promptHash,
            errorCategory: 'UNKNOWN',
            retryable: false,
          },
          'Provider generation failed with unexpected error',
        );
      }

      throw error;
    }
  }
}
