// apps/service/src/provider/anthropic.ts
//
// Anthropic adapter implementing the ModelProvider interface.
// All Anthropic SDK types are confined to this file.
// No vendor types are re-exported or appear in the return type.

import Anthropic from '@anthropic-ai/sdk';
import type { ModelRefType } from '@ai-collab/protocol';
import type {
  ModelProvider,
  ModelConfig,
  ProviderResult,
  ProviderUsage,
  RenderedPrompt,
} from './types.js';
import { ProviderError } from './types.js';

// ============================================================================
// Retry utilities (extractable to shared retry.ts in WBS 8.4.2)
// ============================================================================

/** Maximum number of retry attempts for retryable errors (429, 529). */
const MAX_RETRIES = 3;

/** Base delay for exponential backoff in milliseconds. */
const BASE_DELAY_MS = 1000;

/** Maximum delay cap in milliseconds (30 seconds). */
const MAX_DELAY_MS = 30_000;

/**
 * Calculate backoff delay with full jitter.
 * Formula: random(0, min(cap, base * 2^attempt))
 *
 * Pure function -- extractable to shared retry utility (WBS 8.4.2).
 */
function calculateBackoffDelay(attempt: number): number {
  const exponentialDelay = BASE_DELAY_MS * Math.pow(2, attempt);
  const cappedDelay = Math.min(exponentialDelay, MAX_DELAY_MS);
  return Math.random() * cappedDelay;
}

/**
 * Sleep for the specified number of milliseconds.
 * Extractable to shared retry utility (WBS 8.4.2).
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Determine if an HTTP status code is retryable.
 * Only 429 (rate limit) and 529 (overloaded) trigger retry.
 */
function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 529;
}

// ============================================================================
// Error mapping (status-driven, not class-name-driven)
// ============================================================================

/**
 * Extract the HTTP status code from an error, if present.
 * Works across SDK versions regardless of error class hierarchy.
 */
function getErrorStatus(error: unknown): number | undefined {
  if (
    error !== null &&
    typeof error === 'object' &&
    'status' in error &&
    typeof (error as Record<string, unknown>).status === 'number'
  ) {
    return (error as Record<string, unknown>).status as number;
  }
  return undefined;
}

/**
 * Map an Anthropic SDK error to a ProviderError using status-driven mapping.
 *
 * This function does NOT use `instanceof` checks against SDK error subclasses.
 * It reads the `.status` property from the error object, which is stable across
 * SDK versions. For errors without a status (connection/timeout), it maps to
 * NETWORK.
 */
function mapAnthropicError(
  error: unknown,
  providerRef: ModelRefType,
): ProviderError {
  const status = getErrorStatus(error);
  const cause = error instanceof Error ? error : undefined;
  const rawMessage =
    error instanceof Error ? error.message : String(error);

  if (status !== undefined) {
    // Status-driven mapping
    if (status === 429) {
      return new ProviderError(
        `Anthropic rate limited (429): ${rawMessage}`,
        'RATE_LIMIT',
        { provider: providerRef, retryable: true, cause },
      );
    }
    if (status === 529) {
      return new ProviderError(
        `Anthropic overloaded (529): ${rawMessage}`,
        'RATE_LIMIT',
        { provider: providerRef, retryable: true, cause },
      );
    }
    if (status === 401) {
      return new ProviderError(
        `Anthropic authentication failed (401): ${rawMessage}`,
        'AUTH',
        { provider: providerRef, cause },
      );
    }
    if (status === 403) {
      return new ProviderError(
        `Anthropic permission denied (403): ${rawMessage}`,
        'AUTH',
        { provider: providerRef, cause },
      );
    }
    if (status === 400) {
      return new ProviderError(
        `Anthropic rejected request (400): ${rawMessage}`,
        'INTERNAL',
        { provider: providerRef, cause },
      );
    }
    if (status === 404) {
      return new ProviderError(
        `Anthropic resource not found (404): ${rawMessage}`,
        'INTERNAL',
        { provider: providerRef, cause },
      );
    }
    if (status >= 500) {
      return new ProviderError(
        `Anthropic server error (${status}): ${rawMessage}`,
        'INTERNAL',
        { provider: providerRef, cause },
      );
    }
    // Unrecognized status code
    return new ProviderError(
      `Anthropic error (${status}): ${rawMessage}`,
      'INTERNAL',
      { provider: providerRef, cause },
    );
  }

  // No status property: connection/timeout error
  return new ProviderError(
    `Anthropic connection error: ${rawMessage}`,
    'NETWORK',
    { provider: providerRef, cause },
  );
}

// ============================================================================
// Response parsing
// ============================================================================

/**
 * Extract text content from Anthropic response content blocks.
 * Filters to `type === 'text'` blocks, concatenates with newline.
 * Returns null if no text blocks found.
 */
function extractTextContent(
  content: Anthropic.Messages.ContentBlock[],
): string | null {
  const textBlocks = content.filter(
    (block): block is Anthropic.Messages.TextBlock => block.type === 'text',
  );

  if (textBlocks.length === 0) {
    return null;
  }

  return textBlocks.map((block) => block.text).join('\n');
}

/**
 * Extract usage metadata from Anthropic response with defensive checks.
 * Falls back to 0 for missing fields rather than crashing on property access.
 */
function extractUsage(
  message: Anthropic.Messages.Message,
  latencyMs: number,
): ProviderUsage {
  const usage = message.usage;
  return {
    inputTokens:
      usage && typeof usage.input_tokens === 'number'
        ? usage.input_tokens
        : 0,
    outputTokens:
      usage && typeof usage.output_tokens === 'number'
        ? usage.output_tokens
        : 0,
    latencyMs,
  };
}

// ============================================================================
// AnthropicProvider class
// ============================================================================

/**
 * Anthropic adapter implementing the ModelProvider interface.
 *
 * Responsibilities:
 * - Translate RenderedPrompt to Anthropic Messages API format
 * - Dispatch API calls with retry for 429/529
 * - Parse response content blocks (text extraction)
 * - Extract metadata (token usage, latency)
 * - Map all errors to ProviderError via status-driven mapping
 *
 * Vendor isolation:
 * - All Anthropic SDK types are confined to this file
 * - No SDK types appear in the return type (ProviderResult)
 * - No SDK types are re-exported
 *
 * SDK retry disabled:
 * - The Anthropic SDK retries by default (connection errors, 408, 409, 429,
 *   and >=500). This adapter disables SDK retry via maxRetries: 0 and
 *   implements its own retry for 429 and 529 only.
 * - Documented objection: "The SDK retries other transient failures by default
 *   (connection errors, 408, 409, 429, and >=500). Disabling SDK retry and
 *   limiting retries may reduce resilience during transient network or server
 *   issues. We accept this to keep retry behavior explicit, testable, and
 *   consistent across providers."
 */
export class AnthropicProvider implements ModelProvider {
  private readonly client: Anthropic;
  private readonly defaultModel: string;
  private readonly defaultModelRef: ModelRefType;

  /**
   * @param client - Anthropic SDK client instance (injected for testability).
   *   Production code should create with `new Anthropic({ maxRetries: 0 })`.
   * @param defaultModel - Anthropic model identifier (e.g., 'claude-sonnet-4-20250514').
   *   Validated at construction time.
   * @param defaultModelRef - Domain-level model reference for ProviderResult.model.
   */
  constructor(
    client: Anthropic,
    defaultModel: string,
    defaultModelRef: ModelRefType,
  ) {
    // Model ID verification gate
    if (!defaultModel || defaultModel.trim().length === 0) {
      throw new Error(
        'AnthropicProvider: defaultModel must be a non-empty string',
      );
    }
    if (!defaultModel.startsWith('claude-')) {
      throw new Error(
        `AnthropicProvider: defaultModel "${defaultModel}" does not appear to be a valid Anthropic model ID (expected to start with "claude-")`,
      );
    }

    this.client = client;
    this.defaultModel = defaultModel;
    this.defaultModelRef = defaultModelRef;
  }

  /**
   * Generate text from a rendered prompt via the Anthropic Messages API.
   *
   * Pipeline:
   * 1. Translate RenderedPrompt to Anthropic request format
   * 2. Dispatch API call with retry on 429/529
   * 3. Parse response content blocks (text extraction)
   * 4. Extract metadata (usage, latency)
   * 5. Construct and return ProviderResult
   *
   * @throws ProviderError for all failure modes (status-driven mapping)
   */
  async generate(
    prompt: RenderedPrompt,
    config: ModelConfig,
  ): Promise<ProviderResult<string>> {
    const startTime = Date.now();

    // Step 1: Translate prompt to Anthropic format
    const request: Anthropic.Messages.MessageCreateParamsNonStreaming = {
      model: this.defaultModel,
      max_tokens: config.maxTokens ?? 4096,
      system: prompt.system,
      messages: [{ role: 'user' as const, content: prompt.user }],
      ...(config.temperature !== undefined && {
        temperature: config.temperature,
      }),
      ...(config.stopSequences !== undefined &&
        config.stopSequences.length > 0 && {
          stop_sequences: [...config.stopSequences],
        }),
    };

    // Step 2: Dispatch with retry
    let message: Anthropic.Messages.Message | undefined;
    let lastError: ProviderError | undefined;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        message = await this.client.messages.create(request);
        // Success -- break out of retry loop
        break;
      } catch (error: unknown) {
        const providerError = mapAnthropicError(error, this.defaultModelRef);

        if (providerError.retryable && attempt < MAX_RETRIES) {
          lastError = providerError;
          const delay = calculateBackoffDelay(attempt);
          await sleep(delay);
          continue;
        }

        // Not retryable or retries exhausted
        throw providerError;
      }
    }

    // TypeScript narrowing: if we got here without message, retries exhausted
    // (This should not happen due to the throw above, but guard defensively)
    if (!message) {
      throw lastError ?? new ProviderError(
        'Anthropic retries exhausted with no response',
        'RATE_LIMIT',
        { provider: this.defaultModelRef, retryable: false },
      );
    }

    const latencyMs = Date.now() - startTime;

    // Step 3: Parse response content blocks
    const textContent = extractTextContent(message.content);
    if (textContent === null) {
      throw new ProviderError(
        'Anthropic response contained no text content',
        'INVALID_RESPONSE',
        { provider: this.defaultModelRef },
      );
    }

    // Step 4: Extract metadata (defensive)
    const usage = extractUsage(message, latencyMs);

    // Step 5: Construct ProviderResult
    return {
      content: textContent,
      model: this.defaultModelRef,
      usage,
    };
  }
}
