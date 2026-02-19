// apps/service/src/provider/openai.ts
//
// OpenAI adapter implementing the ModelProvider interface.
// All OpenAI SDK types are confined to this file.
// No vendor types are re-exported or appear in the return type.

import type { ModelRefType } from '@ai-collab/protocol';
import type OpenAI from 'openai';
import type {
  ChatCompletion,
  ChatCompletionCreateParamsNonStreaming,
} from 'openai/resources/chat/completions';
import type { ModelConfig, RenderedPrompt } from './types.js';
import { ProviderError } from './types.js';
import type { ModelProvider, ProviderResult } from './types.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Maximum number of retry attempts for transient errors (429, 500, 503). */
const DEFAULT_MAX_RETRIES = 3;

/** Base delay in milliseconds for the first retry. */
const BASE_DELAY_MS = 1000;

/** Maximum delay cap in milliseconds. */
const MAX_DELAY_MS = 30_000;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * Configuration for OpenAIProvider beyond the shared ModelConfig.
 * These are adapter-specific settings, not exposed to callers.
 */
export interface OpenAIProviderConfig {
  /** Maximum retry attempts for transient errors. Default: 3. */
  readonly maxRetries?: number;
}

// ---------------------------------------------------------------------------
// Internal helpers (extractable to shared retry.ts in WBS 8.4.2)
// ---------------------------------------------------------------------------

/**
 * Calculate exponential backoff delay with full jitter.
 *
 * Formula: random(0, min(cap, baseDelay * 2^attempt))
 *
 * This is a pure function suitable for future extraction to shared retry.ts
 * (WBS 8.4.2).
 */
function calculateBackoffDelay(attempt: number): number {
  const exponentialDelay = BASE_DELAY_MS * Math.pow(2, attempt);
  const cappedDelay = Math.min(exponentialDelay, MAX_DELAY_MS);
  return Math.random() * cappedDelay;
}

/**
 * Sleep for the specified duration.
 * Uses real setTimeout -- testable via vi.useFakeTimers().
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Determine if an OpenAI SDK error is retryable based on status code.
 *
 * Retryable errors:
 * - 429: Rate limit
 * - 500: Internal server error
 * - 503: Service unavailable
 */
function isRetryableError(error: unknown): boolean {
  if (
    error !== null &&
    typeof error === 'object' &&
    'status' in error &&
    typeof (error as { status: unknown }).status === 'number'
  ) {
    const status = (error as { status: number }).status;
    return status === 429 || status === 500 || status === 503;
  }
  return false;
}

/**
 * Map an OpenAI SDK error to a ProviderError.
 *
 * This function examines the error's status code and type to determine
 * the appropriate ProviderErrorCategory. All OpenAI SDK types are consumed
 * here and translated to domain types -- nothing leaks past this function.
 */
function mapOpenAIError(
  error: unknown,
  modelRef: ModelRefType,
): ProviderError {
  // Handle OpenAI SDK APIError instances (they have a `status` property)
  if (
    error !== null &&
    typeof error === 'object' &&
    'status' in error &&
    typeof (error as { status: unknown }).status === 'number'
  ) {
    const apiError = error as { status: number; message: string; code?: string | null };
    const status = apiError.status;
    const message = apiError.message ?? 'Unknown OpenAI API error';

    // Rate limit
    if (status === 429) {
      return new ProviderError(message, 'RATE_LIMIT', {
        provider: modelRef,
        retryable: true,
        cause: error,
      });
    }

    // Authentication
    if (status === 401) {
      return new ProviderError(message, 'AUTH', {
        provider: modelRef,
        retryable: false,
        cause: error,
      });
    }

    // Permission denied
    if (status === 403) {
      return new ProviderError(message, 'AUTH', {
        provider: modelRef,
        retryable: false,
        cause: error,
      });
    }

    // Server errors (retryable)
    if (status === 500 || status === 503) {
      return new ProviderError(message, 'INTERNAL', {
        provider: modelRef,
        retryable: true,
        cause: error,
      });
    }

    // Bad request (includes context_length_exceeded)
    if (status === 400) {
      return new ProviderError(message, 'INVALID_RESPONSE', {
        provider: modelRef,
        retryable: false,
        cause: error,
      });
    }

    // Not found (invalid model name, etc.)
    if (status === 404) {
      return new ProviderError(message, 'INVALID_RESPONSE', {
        provider: modelRef,
        retryable: false,
        cause: error,
      });
    }

    // Unprocessable entity
    if (status === 422) {
      return new ProviderError(message, 'INVALID_RESPONSE', {
        provider: modelRef,
        retryable: false,
        cause: error,
      });
    }

    // Conflict
    if (status === 409) {
      return new ProviderError(message, 'INTERNAL', {
        provider: modelRef,
        retryable: false,
        cause: error,
      });
    }

    // Any other status
    return new ProviderError(message, 'INTERNAL', {
      provider: modelRef,
      retryable: false,
      cause: error,
    });
  }

  // Handle connection errors (no status code -- network-level failures)
  if (error instanceof Error) {
    // APIConnectionError and APIConnectionTimeoutError don't have status
    // They represent network-level failures
    const name = error.name ?? '';
    if (name.includes('Connection') || name.includes('Timeout')) {
      return new ProviderError(error.message, 'NETWORK', {
        provider: modelRef,
        retryable: false,
        cause: error,
      });
    }

    return new ProviderError(error.message, 'INTERNAL', {
      provider: modelRef,
      retryable: false,
      cause: error,
    });
  }

  // Unknown error shape
  return new ProviderError('Unknown OpenAI error', 'INTERNAL', {
    provider: modelRef,
    retryable: false,
    cause: error,
  });
}

// ---------------------------------------------------------------------------
// OpenAIProvider
// ---------------------------------------------------------------------------

/**
 * ModelProvider implementation for the OpenAI Chat Completions API.
 *
 * Translates between the normalized ModelProvider contract and the
 * OpenAI SDK. No OpenAI SDK types appear in the public interface
 * (INV-13, API Boundaries Section 5).
 *
 * Constructor receives the OpenAI client via dependency injection
 * for testability. Production code creates the real client; tests
 * provide a mock.
 *
 * SDK retry disabled:
 * - The OpenAI SDK retries by default (connection errors, 408, 409, 429,
 *   and >=500). This adapter disables SDK retry at the **call site** via
 *   `{ maxRetries: 0 }` passed as the second argument to `create()`.
 *   This is enforced per request, regardless of how the injected client
 *   was constructed.
 * - Documented objection: "The SDK retries other transient failures by default
 *   (connection errors, 408, 409, 429, and >=500). Disabling SDK retry and
 *   limiting retries to 429/500/503 may reduce resilience during transient
 *   network or server issues. We accept this to keep retry behavior explicit,
 *   testable, and consistent across providers."
 *
 * Error contract:
 * - Returns ProviderResult<string> on success
 * - Throws ProviderError on failure (with structured category)
 */
export class OpenAIProvider implements ModelProvider {
  private readonly client: OpenAI;
  private readonly defaultModel: string;
  private readonly defaultModelRef: ModelRefType;
  private readonly maxRetries: number;

  /**
   * @param client - OpenAI SDK client instance (injected for testability)
   * @param defaultModel - OpenAI model identifier (e.g., OPENAI_DEFAULT_MODEL).
   *   Supplied by the registration layer. No hard-coded default.
   * @param defaultModelRef - Domain-level model reference for ProviderResult.model
   * @param config - Optional adapter-specific configuration
   */
  constructor(
    client: OpenAI,
    defaultModel: string,
    defaultModelRef: ModelRefType,
    config?: OpenAIProviderConfig,
  ) {
    this.client = client;
    this.defaultModel = defaultModel;
    this.defaultModelRef = defaultModelRef;
    this.maxRetries = config?.maxRetries ?? DEFAULT_MAX_RETRIES;
  }

  /**
   * Generate text from a rendered prompt using the OpenAI Chat Completions API.
   *
   * Pipeline:
   * 1. Translate RenderedPrompt to OpenAI messages format
   * 2. Dispatch to OpenAI API with { maxRetries: 0 } (with adapter retry for 429/500/503)
   * 3. Check for refusal response (explicit field check)
   * 4. Parse response content
   * 5. Extract metadata (token usage, model)
   * 6. Construct ProviderResult
   *
   * @param prompt - Rendered prompt with system and user messages
   * @param config - Optional model configuration overrides
   * @returns Generated content with usage metadata
   * @throws ProviderError with category for all failure modes
   */
  async generate(
    prompt: RenderedPrompt,
    config: ModelConfig,
  ): Promise<ProviderResult<string>> {
    // Step 1: Translate prompt to OpenAI format (typed, no Record<string, unknown>)
    const params = this.translatePrompt(prompt, config);

    // Step 2: Dispatch with retry (SDK retries disabled at call site)
    const startTime = Date.now();
    const response = await this.dispatchWithRetry(params);
    const latencyMs = Date.now() - startTime;

    // Step 3: Check for refusal (explicit field check only)
    this.checkRefusal(response);

    // Step 4: Parse content
    const content = this.parseContent(response);

    // Step 5: Extract metadata
    const usage = this.extractUsage(response, latencyMs);
    const model = this.extractModel(response);

    // Step 6: Construct result
    return {
      content,
      model,
      usage,
    };
  }

  /**
   * Translate a RenderedPrompt to OpenAI Chat Completions API format.
   *
   * Uses typed `ChatCompletionCreateParamsNonStreaming` directly.
   * No `Record<string, unknown>` type escapes.
   *
   * OpenAI format: messages array with role/content objects.
   * - System message: { role: 'system', content: prompt.system }
   * - User message: { role: 'user', content: prompt.user }
   */
  private translatePrompt(
    prompt: RenderedPrompt,
    config: ModelConfig,
  ): ChatCompletionCreateParamsNonStreaming {
    return {
      model: this.defaultModel,
      messages: [
        { role: 'system' as const, content: prompt.system },
        { role: 'user' as const, content: prompt.user },
      ],
      ...(config.temperature !== undefined && {
        temperature: config.temperature,
      }),
      ...(config.maxTokens !== undefined && {
        max_tokens: config.maxTokens,
      }),
      ...(config.stopSequences !== undefined &&
        config.stopSequences.length > 0 && {
          stop: [...config.stopSequences],
        }),
    };
  }

  /**
   * Dispatch the API call with retry logic for transient errors.
   *
   * SDK retries are disabled at the call site via `{ maxRetries: 0 }`
   * as the second argument to `create()`. This overrides any client-level
   * default, ensuring the adapter's own retry logic is the sole retry
   * mechanism.
   *
   * Retries on:
   * - 429: Rate limit
   * - 500: Internal server error
   * - 503: Service unavailable
   *
   * Uses exponential backoff with full jitter.
   */
  private async dispatchWithRetry(
    params: ChatCompletionCreateParamsNonStreaming,
  ): Promise<ChatCompletion> {
    let lastError: unknown;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        // Per-request { maxRetries: 0 } disables SDK retry regardless of
        // how the injected client was constructed.
        return await this.client.chat.completions.create(
          params,
          { maxRetries: 0 },
        );
      } catch (error: unknown) {
        lastError = error;

        // Only retry on transient errors and if we have attempts remaining
        if (attempt < this.maxRetries && isRetryableError(error)) {
          const delay = calculateBackoffDelay(attempt);
          await sleep(delay);
          continue;
        }

        // Non-retryable or retries exhausted: map and throw
        throw mapOpenAIError(error, this.defaultModelRef);
      }
    }

    // Should not reach here, but defensive
    throw mapOpenAIError(lastError, this.defaultModelRef);
  }

  /**
   * Check if the response contains a refusal.
   *
   * OpenAI models may refuse to comply with a request. When this happens,
   * `choices[0].message.refusal` contains a string explaining the refusal.
   * This is distinct from empty content and must be detected separately.
   *
   * This is an explicit field check ONLY. No heuristic content interpretation.
   *
   * @throws ProviderError with INVALID_RESPONSE if refusal detected
   */
  private checkRefusal(response: ChatCompletion): void {
    const choice = response.choices?.[0];
    if (!choice) {
      return; // Will be caught by parseContent
    }

    const refusal = (choice.message as { refusal?: string | null }).refusal;
    if (refusal) {
      throw new ProviderError(
        'Model refused to generate response',
        'INVALID_RESPONSE',
        {
          provider: this.defaultModelRef,
          retryable: false,
          cause: new Error(`Refusal: ${refusal}`),
        },
      );
    }
  }

  /**
   * Parse the text content from the OpenAI response.
   *
   * Extracts `choices[0].message.content`. Rejects responses with:
   * - No choices array or empty choices
   * - Null content
   * - Empty string content
   *
   * @throws ProviderError with INVALID_RESPONSE if no valid content
   */
  private parseContent(response: ChatCompletion): string {
    const choice = response.choices?.[0];
    if (!choice) {
      throw new ProviderError(
        'OpenAI response contains no choices',
        'INVALID_RESPONSE',
        {
          provider: this.defaultModelRef,
          retryable: false,
        },
      );
    }

    const content = choice.message?.content;
    if (content === null || content === undefined || content.trim() === '') {
      throw new ProviderError(
        'OpenAI response contains no content',
        'INVALID_RESPONSE',
        {
          provider: this.defaultModelRef,
          retryable: false,
        },
      );
    }

    return content;
  }

  /**
   * Extract token usage metadata from the OpenAI response.
   *
   * Maps OpenAI's `prompt_tokens` and `completion_tokens` to the
   * normalized `ProviderUsage` shape with `inputTokens` and `outputTokens`.
   *
   * If usage data is missing (defensive), defaults to 0.
   */
  private extractUsage(
    response: ChatCompletion,
    latencyMs: number,
  ): { inputTokens: number; outputTokens: number; latencyMs: number } {
    const usage = response.usage;
    return {
      inputTokens: usage?.prompt_tokens ?? 0,
      outputTokens: usage?.completion_tokens ?? 0,
      latencyMs,
    };
  }

  /**
   * Extract the model identifier from the OpenAI response.
   *
   * OpenAI returns the actual model string used (which may differ from the
   * requested model alias). We use the response model string as the `name`
   * field in the ModelRef, but keep the configured vendor from the constructor.
   */
  private extractModel(response: ChatCompletion): ModelRefType {
    return {
      vendor: this.defaultModelRef.vendor,
      name: response.model ?? this.defaultModelRef.name,
    };
  }
}
