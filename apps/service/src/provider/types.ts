// apps/service/src/provider/types.ts
import type { RenderedPrompt } from '@ai-collab/prompts';
import type { ModelRefType } from '@ai-collab/protocol';

// Re-export RenderedPrompt so provider consumers do not need a direct
// dependency on @ai-collab/prompts. This is a convenience re-export,
// not a duplicate type definition.
export type { RenderedPrompt } from '@ai-collab/prompts';

/**
 * Configuration for a model generation request.
 * All fields optional to allow adapter defaults.
 */
export interface ModelConfig {
  /** Sampling temperature. Range: [0, 2]. */
  readonly temperature?: number;
  /**
   * Maximum number of OUTPUT tokens to generate.
   *
   * This limit applies to the model's generated response only,
   * NOT to input tokens. If a request has 10K input tokens and
   * maxTokens: 4096, the total token count could reach 14K+ tokens.
   *
   * Aligns with Anthropic and OpenAI SDK conventions where
   * max_tokens limits generated tokens, not input tokens.
   *
   * Budget enforcement (8.4.6) uses this field to limit output
   * token costs per individual API call.
   *
   * Must be > 0 when provided.
   */
  readonly maxTokens?: number;
  /** Stop sequences that terminate generation. */
  readonly stopSequences?: readonly string[];
}

/**
 * Usage metadata from a provider response.
 */
export interface ProviderUsage {
  /** Number of input tokens consumed. */
  readonly inputTokens: number;
  /** Number of output tokens generated. */
  readonly outputTokens: number;
  /** Request latency in milliseconds. */
  readonly latencyMs: number;
}

/**
 * Successful result from a model provider.
 * @template T The content type (string for text generation).
 */
export interface ProviderResult<T> {
  /** Generated content. */
  readonly content: T;
  /** Model that produced the response. */
  readonly model: ModelRefType;
  /** Token usage and timing metadata. */
  readonly usage: ProviderUsage;
}

/**
 * Error categories for provider failures.
 * These are domain-level categories, NOT protocol ErrorCode values.
 * Mapped to protocol ErrorCodes via mapProviderErrorToServiceError().
 */
export type ProviderErrorCategory =
  | 'RATE_LIMIT'
  | 'AUTH'
  | 'NETWORK'
  | 'INVALID_RESPONSE'
  | 'INTERNAL';

/**
 * Domain error type for provider failures.
 * Thrown by ModelProvider implementations.
 * Caught by service/orchestration layer and mapped to ServiceError.
 *
 * Extends Error for stack trace and instanceof support.
 * The `cause` field preserves the original vendor SDK error for logging
 * without exposing it to callers.
 */
export class ProviderError extends Error {
  readonly category: ProviderErrorCategory;
  readonly provider?: ModelRefType;
  readonly retryable: boolean;

  constructor(
    message: string,
    category: ProviderErrorCategory,
    options?: {
      provider?: ModelRefType;
      retryable?: boolean;
      cause?: unknown;
    },
  ) {
    super(message, { cause: options?.cause });
    this.name = 'ProviderError';
    this.category = category;
    this.provider = options?.provider;
    this.retryable = options?.retryable ?? false;
  }
}

/**
 * Interface for LLM model providers.
 *
 * Adapters implement this interface to translate between the normalized
 * provider contract and vendor-specific APIs. No vendor SDK types
 * appear in this interface (INV-13, API Boundaries Section 5).
 *
 * Error contract:
 * - Returns ProviderResult<string> on success
 * - Throws ProviderError on failure (with structured category)
 */
export interface ModelProvider {
  /**
   * Generate text from a rendered prompt.
   *
   * @param prompt - Rendered prompt with system and user messages
   * @param config - Optional model configuration overrides
   * @returns Generated content with usage metadata
   * @throws ProviderError with category for all failure modes
   */
  generate(prompt: RenderedPrompt, config: ModelConfig): Promise<ProviderResult<string>>;
}
