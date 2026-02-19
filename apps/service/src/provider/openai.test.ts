// apps/service/src/provider/openai.test.ts
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ModelRefType } from '@ai-collab/protocol';
import type { ModelConfig, RenderedPrompt } from './types.js';
import { ProviderError } from './types.js';
import { OpenAIProvider } from './openai.js';

// ---------------------------------------------------------------------------
// Test fixtures
// ---------------------------------------------------------------------------

const TEST_MODEL_REF: ModelRefType = { vendor: 'openai', name: 'gpt-4o' };
const TEST_MODEL_STRING = 'gpt-4o';

function createPrompt(overrides?: Partial<RenderedPrompt>): RenderedPrompt {
  return {
    system: 'You are a planner.',
    user: 'Create a plan for X.',
    metadata: {
      templateId: 'plan-v1',
      templateVersion: '1.0.0',
      artifactType: 'plan',
    },
    ...overrides,
  };
}

function createConfig(overrides?: Partial<ModelConfig>): ModelConfig {
  return { ...overrides };
}

/**
 * Create a mock ChatCompletion response matching the OpenAI SDK shape.
 */
function createMockCompletion(overrides?: Record<string, unknown>): Record<string, unknown> {
  return {
    id: 'chatcmpl-abc123',
    object: 'chat.completion',
    created: 1700000000,
    model: 'gpt-4o-2024-08-06',
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: 'Generated plan content here.',
          refusal: null,
        },
        finish_reason: 'stop',
      },
    ],
    usage: {
      prompt_tokens: 150,
      completion_tokens: 80,
      total_tokens: 230,
    },
    ...overrides,
  };
}

/**
 * Create a mock OpenAI client with injectable behavior.
 * The mock captures both the params and the per-request options argument.
 */
function createMockClient(
  createFn?: (...args: unknown[]) => Promise<unknown>,
) {
  const defaultCreate = async () => createMockCompletion();
  return {
    chat: {
      completions: {
        create: createFn ?? defaultCreate,
      },
    },
  } as unknown as import('openai').default;
}

/**
 * Create an OpenAI SDK-style APIError.
 */
function createAPIError(
  status: number,
  message: string,
  options?: { code?: string },
): Error & { status: number; code?: string | null } {
  const error = new Error(message) as Error & { status: number; code?: string | null };
  error.status = status;
  error.code = options?.code ?? null;
  error.name = status === 429
    ? 'RateLimitError'
    : status === 401
    ? 'AuthenticationError'
    : status === 403
    ? 'PermissionDeniedError'
    : status === 400
    ? 'BadRequestError'
    : status === 404
    ? 'NotFoundError'
    : status === 422
    ? 'UnprocessableEntityError'
    : status === 409
    ? 'ConflictError'
    : status === 500
    ? 'InternalServerError'
    : 'APIError';
  return error;
}

/**
 * Create a connection error (no status code).
 */
function createConnectionError(message: string, timeout = false): Error {
  const error = new Error(message);
  error.name = timeout ? 'APIConnectionTimeoutError' : 'APIConnectionError';
  return error;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('OpenAIProvider', () => {
  // ========================================================================
  // 8.3.1 -- Prompt Translation
  // ========================================================================

  describe('Prompt Translation (8.3.1)', () => {
    test('OAI-PROMPT-1: translates RenderedPrompt to OpenAI messages format', async () => {
      let capturedParams: Record<string, unknown> | undefined;

      const client = createMockClient(async (params: unknown) => {
        capturedParams = params as Record<string, unknown>;
        return createMockCompletion();
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);
      await provider.generate(createPrompt(), createConfig());

      expect(capturedParams).toBeDefined();
      expect(capturedParams!.model).toBe('gpt-4o');
      expect(capturedParams!.messages).toEqual([
        { role: 'system', content: 'You are a planner.' },
        { role: 'user', content: 'Create a plan for X.' },
      ]);
    });

    test('OAI-PROMPT-2: includes temperature when provided', async () => {
      let capturedParams: Record<string, unknown> | undefined;

      const client = createMockClient(async (params: unknown) => {
        capturedParams = params as Record<string, unknown>;
        return createMockCompletion();
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);
      await provider.generate(createPrompt(), createConfig({ temperature: 0.3 }));

      expect(capturedParams!.temperature).toBe(0.3);
    });

    test('OAI-PROMPT-3: includes max_tokens when maxTokens provided', async () => {
      let capturedParams: Record<string, unknown> | undefined;

      const client = createMockClient(async (params: unknown) => {
        capturedParams = params as Record<string, unknown>;
        return createMockCompletion();
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);
      await provider.generate(createPrompt(), createConfig({ maxTokens: 2048 }));

      expect(capturedParams!.max_tokens).toBe(2048);
    });

    test('OAI-PROMPT-4: includes stop sequences when provided', async () => {
      let capturedParams: Record<string, unknown> | undefined;

      const client = createMockClient(async (params: unknown) => {
        capturedParams = params as Record<string, unknown>;
        return createMockCompletion();
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);
      await provider.generate(
        createPrompt(),
        createConfig({ stopSequences: ['STOP', 'END'] }),
      );

      expect(capturedParams!.stop).toEqual(['STOP', 'END']);
    });

    test('OAI-PROMPT-5: omits optional fields when not provided', async () => {
      let capturedParams: Record<string, unknown> | undefined;

      const client = createMockClient(async (params: unknown) => {
        capturedParams = params as Record<string, unknown>;
        return createMockCompletion();
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);
      await provider.generate(createPrompt(), createConfig());

      expect(capturedParams!.temperature).toBeUndefined();
      expect(capturedParams!.max_tokens).toBeUndefined();
      expect(capturedParams!.stop).toBeUndefined();
    });

    test('OAI-PROMPT-6: returns ProviderResult on successful generation', async () => {
      const client = createMockClient();
      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);

      const result = await provider.generate(createPrompt(), createConfig());

      expect(result.content).toBe('Generated plan content here.');
      expect(result.model.vendor).toBe('openai');
      expect(result.usage.inputTokens).toBe(150);
      expect(result.usage.outputTokens).toBe(80);
      expect(result.usage.latencyMs).toBeGreaterThanOrEqual(0);
    });
  });

  // ========================================================================
  // 8.3.2 -- Error Handling
  // ========================================================================

  describe('Error Handling (8.3.2)', () => {
    test('OAI-ERR-1: maps 429 RateLimitError to RATE_LIMIT category', async () => {
      const client = createMockClient(async () => {
        throw createAPIError(429, 'Rate limit exceeded');
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 0,
      });

      await expect(provider.generate(createPrompt(), createConfig())).rejects.toThrow(
        ProviderError,
      );

      try {
        await provider.generate(createPrompt(), createConfig());
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('RATE_LIMIT');
        expect((err as ProviderError).retryable).toBe(true);
        expect((err as ProviderError).provider).toEqual(TEST_MODEL_REF);
      }
    });

    test('OAI-ERR-2: maps 401 AuthenticationError to AUTH category', async () => {
      const client = createMockClient(async () => {
        throw createAPIError(401, 'Invalid API key');
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 0,
      });

      try {
        await provider.generate(createPrompt(), createConfig());
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('AUTH');
        expect((err as ProviderError).retryable).toBe(false);
      }
    });

    test('OAI-ERR-3: maps 403 PermissionDeniedError to AUTH category', async () => {
      const client = createMockClient(async () => {
        throw createAPIError(403, 'Permission denied');
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 0,
      });

      try {
        await provider.generate(createPrompt(), createConfig());
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('AUTH');
        expect((err as ProviderError).retryable).toBe(false);
      }
    });

    test('OAI-ERR-4: maps 400 BadRequestError to INVALID_RESPONSE category', async () => {
      const client = createMockClient(async () => {
        throw createAPIError(400, 'Invalid request');
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 0,
      });

      try {
        await provider.generate(createPrompt(), createConfig());
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('INVALID_RESPONSE');
        expect((err as ProviderError).retryable).toBe(false);
      }
    });

    test('OAI-ERR-CTX: maps context_length_exceeded (400) to INVALID_RESPONSE', async () => {
      const client = createMockClient(async () => {
        throw createAPIError(400, 'This model\'s maximum context length is 8192 tokens', {
          code: 'context_length_exceeded',
        });
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 0,
      });

      try {
        await provider.generate(createPrompt(), createConfig());
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('INVALID_RESPONSE');
        expect((err as ProviderError).retryable).toBe(false);
      }
    });

    test('OAI-ERR-5: maps 404 NotFoundError to INVALID_RESPONSE category', async () => {
      const client = createMockClient(async () => {
        throw createAPIError(404, 'Model not found');
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 0,
      });

      try {
        await provider.generate(createPrompt(), createConfig());
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('INVALID_RESPONSE');
      }
    });

    test('OAI-ERR-6: maps 500 InternalServerError to INTERNAL category', async () => {
      const client = createMockClient(async () => {
        throw createAPIError(500, 'Internal server error');
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 0,
      });

      try {
        await provider.generate(createPrompt(), createConfig());
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('INTERNAL');
        expect((err as ProviderError).retryable).toBe(true);
      }
    });

    test('OAI-ERR-7: maps 503 to INTERNAL with retryable', async () => {
      const client = createMockClient(async () => {
        throw createAPIError(503, 'Service unavailable');
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 0,
      });

      try {
        await provider.generate(createPrompt(), createConfig());
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('INTERNAL');
        expect((err as ProviderError).retryable).toBe(true);
      }
    });

    test('OAI-ERR-8: maps APIConnectionError to NETWORK category', async () => {
      const client = createMockClient(async () => {
        throw createConnectionError('Connection refused');
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 0,
      });

      try {
        await provider.generate(createPrompt(), createConfig());
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('NETWORK');
        expect((err as ProviderError).retryable).toBe(false);
      }
    });

    test('OAI-ERR-9: maps APIConnectionTimeoutError to NETWORK category', async () => {
      const client = createMockClient(async () => {
        throw createConnectionError('Connection timed out', true);
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 0,
      });

      try {
        await provider.generate(createPrompt(), createConfig());
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('NETWORK');
      }
    });

    test('OAI-ERR-10: maps 422 UnprocessableEntityError to INVALID_RESPONSE', async () => {
      const client = createMockClient(async () => {
        throw createAPIError(422, 'Unprocessable entity');
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 0,
      });

      try {
        await provider.generate(createPrompt(), createConfig());
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('INVALID_RESPONSE');
      }
    });

    test('OAI-ERR-11: maps 409 ConflictError to INTERNAL', async () => {
      const client = createMockClient(async () => {
        throw createAPIError(409, 'Conflict');
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 0,
      });

      try {
        await provider.generate(createPrompt(), createConfig());
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('INTERNAL');
        expect((err as ProviderError).retryable).toBe(false);
      }
    });

    test('OAI-ERR-12: maps unknown error to INTERNAL', async () => {
      const client = createMockClient(async () => {
        throw new Error('Something unexpected');
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 0,
      });

      try {
        await provider.generate(createPrompt(), createConfig());
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('INTERNAL');
      }
    });

    test('OAI-ERR-13: ProviderError preserves cause for logging', async () => {
      const originalError = createAPIError(401, 'Invalid API key: sk-xxx...');
      const client = createMockClient(async () => {
        throw originalError;
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 0,
      });

      try {
        await provider.generate(createPrompt(), createConfig());
      } catch (err) {
        expect((err as ProviderError).cause).toBe(originalError);
      }
    });

    test('OAI-ERR-14: all ProviderErrors carry provider ref', async () => {
      const errors = [
        createAPIError(429, 'Rate limit'),
        createAPIError(401, 'Auth fail'),
        createAPIError(400, 'Bad request'),
        createConnectionError('Network down'),
      ];

      for (const error of errors) {
        const client = createMockClient(async () => {
          throw error;
        });
        const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
          maxRetries: 0,
        });

        try {
          await provider.generate(createPrompt(), createConfig());
        } catch (err) {
          expect((err as ProviderError).provider).toEqual(TEST_MODEL_REF);
        }
      }
    });
  });

  // ========================================================================
  // 8.3.2 -- Retry Logic
  // ========================================================================

  describe('Retry Logic (8.3.2)', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    test('OAI-RETRY-0: passes { maxRetries: 0 } as second argument to create()', async () => {
      let capturedRequestOptions: unknown | undefined;

      const client = createMockClient(async (_params: unknown, options: unknown) => {
        capturedRequestOptions = options;
        return createMockCompletion();
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);
      await provider.generate(createPrompt(), createConfig());

      expect(capturedRequestOptions).toBeDefined();
      expect(capturedRequestOptions).toEqual({ maxRetries: 0 });
    });

    test('OAI-RETRY-1: retries on 429 up to maxRetries then throws', async () => {
      let attempts = 0;
      const client = createMockClient(async () => {
        attempts++;
        throw createAPIError(429, 'Rate limit exceeded');
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 2,
      });

      const promise = provider.generate(createPrompt(), createConfig());

      // Advance through retries
      for (let i = 0; i < 3; i++) {
        await vi.advanceTimersByTimeAsync(60_000);
      }

      await expect(promise).rejects.toThrow(ProviderError);
      expect(attempts).toBe(3); // 1 initial + 2 retries
    });

    test('OAI-RETRY-2: retries on 500 server error', async () => {
      let attempts = 0;
      const client = createMockClient(async () => {
        attempts++;
        if (attempts <= 2) {
          throw createAPIError(500, 'Internal server error');
        }
        return createMockCompletion();
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 3,
      });

      const promise = provider.generate(createPrompt(), createConfig());

      // Advance through retries
      for (let i = 0; i < 3; i++) {
        await vi.advanceTimersByTimeAsync(60_000);
      }

      const result = await promise;
      expect(result.content).toBe('Generated plan content here.');
      expect(attempts).toBe(3); // 2 failures + 1 success
    });

    test('OAI-RETRY-3: retries on 503 service unavailable', async () => {
      let attempts = 0;
      const client = createMockClient(async () => {
        attempts++;
        if (attempts === 1) {
          throw createAPIError(503, 'Service unavailable');
        }
        return createMockCompletion();
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 3,
      });

      const promise = provider.generate(createPrompt(), createConfig());
      await vi.advanceTimersByTimeAsync(60_000);
      const result = await promise;

      expect(result.content).toBe('Generated plan content here.');
      expect(attempts).toBe(2);
    });

    test('OAI-RETRY-4: does NOT retry on 401 auth error', async () => {
      let attempts = 0;
      const client = createMockClient(async () => {
        attempts++;
        throw createAPIError(401, 'Invalid API key');
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 3,
      });

      await expect(provider.generate(createPrompt(), createConfig())).rejects.toThrow(
        ProviderError,
      );
      expect(attempts).toBe(1); // No retries
    });

    test('OAI-RETRY-5: does NOT retry on 400 bad request', async () => {
      let attempts = 0;
      const client = createMockClient(async () => {
        attempts++;
        throw createAPIError(400, 'Bad request');
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 3,
      });

      await expect(provider.generate(createPrompt(), createConfig())).rejects.toThrow(
        ProviderError,
      );
      expect(attempts).toBe(1);
    });

    test('OAI-RETRY-6: does NOT retry on network error', async () => {
      let attempts = 0;
      const client = createMockClient(async () => {
        attempts++;
        throw createConnectionError('Connection refused');
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 3,
      });

      await expect(provider.generate(createPrompt(), createConfig())).rejects.toThrow(
        ProviderError,
      );
      expect(attempts).toBe(1);
    });

    test('OAI-RETRY-7: successful first attempt does not retry', async () => {
      let attempts = 0;
      const client = createMockClient(async () => {
        attempts++;
        return createMockCompletion();
      });

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF, {
        maxRetries: 3,
      });

      const result = await provider.generate(createPrompt(), createConfig());
      expect(result.content).toBe('Generated plan content here.');
      expect(attempts).toBe(1);
    });
  });

  // ========================================================================
  // 8.3.3 -- Metadata Extraction
  // ========================================================================

  describe('Metadata Extraction (8.3.3)', () => {
    test('OAI-META-1: extracts token usage from response', async () => {
      const client = createMockClient(async () =>
        createMockCompletion({
          usage: {
            prompt_tokens: 200,
            completion_tokens: 100,
            total_tokens: 300,
          },
        }),
      );

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);
      const result = await provider.generate(createPrompt(), createConfig());

      expect(result.usage.inputTokens).toBe(200);
      expect(result.usage.outputTokens).toBe(100);
    });

    test('OAI-META-2: extracts model identifier from response', async () => {
      const client = createMockClient(async () =>
        createMockCompletion({ model: 'gpt-4o-2024-08-06' }),
      );

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);
      const result = await provider.generate(createPrompt(), createConfig());

      expect(result.model.vendor).toBe('openai');
      expect(result.model.name).toBe('gpt-4o-2024-08-06');
    });

    test('OAI-META-3: falls back to default model ref when response model is missing', async () => {
      const client = createMockClient(async () =>
        createMockCompletion({ model: undefined }),
      );

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);
      const result = await provider.generate(createPrompt(), createConfig());

      expect(result.model).toEqual(TEST_MODEL_REF);
    });

    test('OAI-META-4: latencyMs is a non-negative number', async () => {
      const client = createMockClient();
      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);

      const result = await provider.generate(createPrompt(), createConfig());

      expect(result.usage.latencyMs).toBeGreaterThanOrEqual(0);
      expect(typeof result.usage.latencyMs).toBe('number');
    });

    test('OAI-META-5: defaults token counts to 0 when usage is missing', async () => {
      const client = createMockClient(async () =>
        createMockCompletion({ usage: undefined }),
      );

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);
      const result = await provider.generate(createPrompt(), createConfig());

      expect(result.usage.inputTokens).toBe(0);
      expect(result.usage.outputTokens).toBe(0);
    });

    test('OAI-META-6: ProviderResult carries correct shape', async () => {
      const client = createMockClient();
      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);

      const result = await provider.generate(createPrompt(), createConfig());

      // Verify full ProviderResult shape
      expect(result).toHaveProperty('content');
      expect(result).toHaveProperty('model');
      expect(result).toHaveProperty('usage');
      expect(result.model).toHaveProperty('vendor');
      expect(result.model).toHaveProperty('name');
      expect(result.usage).toHaveProperty('inputTokens');
      expect(result.usage).toHaveProperty('outputTokens');
      expect(result.usage).toHaveProperty('latencyMs');
    });
  });

  // ========================================================================
  // 8.3.4 -- Response Parsing
  // ========================================================================

  describe('Response Parsing (8.3.4)', () => {
    test('OAI-PARSE-1: extracts content from choices[0].message.content', async () => {
      const client = createMockClient(async () =>
        createMockCompletion({
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: 'This is the plan output.',
                refusal: null,
              },
              finish_reason: 'stop',
            },
          ],
        }),
      );

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);
      const result = await provider.generate(createPrompt(), createConfig());

      expect(result.content).toBe('This is the plan output.');
    });

    test('OAI-PARSE-2: rejects response with empty choices array', async () => {
      const client = createMockClient(async () =>
        createMockCompletion({ choices: [] }),
      );

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);

      try {
        await provider.generate(createPrompt(), createConfig());
        expect.fail('should have thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('INVALID_RESPONSE');
        expect((err as ProviderError).message).toContain('no choices');
      }
    });

    test('OAI-PARSE-3: rejects refusal response via explicit field check', async () => {
      const client = createMockClient(async () =>
        createMockCompletion({
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: null,
                refusal: 'I cannot assist with that request.',
              },
              finish_reason: 'stop',
            },
          ],
        }),
      );

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);

      try {
        await provider.generate(createPrompt(), createConfig());
        expect.fail('should have thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('INVALID_RESPONSE');
        expect((err as ProviderError).message).toContain('refused');
      }
    });

    test('OAI-PARSE-4: rejects response with null content', async () => {
      const client = createMockClient(async () =>
        createMockCompletion({
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: null,
                refusal: null,
              },
              finish_reason: 'stop',
            },
          ],
        }),
      );

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);

      try {
        await provider.generate(createPrompt(), createConfig());
        expect.fail('should have thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('INVALID_RESPONSE');
        expect((err as ProviderError).message).toContain('no content');
      }
    });

    test('OAI-PARSE-5: rejects response with empty string content', async () => {
      const client = createMockClient(async () =>
        createMockCompletion({
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: '',
                refusal: null,
              },
              finish_reason: 'stop',
            },
          ],
        }),
      );

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);

      try {
        await provider.generate(createPrompt(), createConfig());
        expect.fail('should have thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('INVALID_RESPONSE');
      }
    });

    test('OAI-PARSE-6: rejects response with whitespace-only content', async () => {
      const client = createMockClient(async () =>
        createMockCompletion({
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: '   \n\t  ',
                refusal: null,
              },
              finish_reason: 'stop',
            },
          ],
        }),
      );

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);

      try {
        await provider.generate(createPrompt(), createConfig());
        expect.fail('should have thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        expect((err as ProviderError).category).toBe('INVALID_RESPONSE');
      }
    });

    test('OAI-PARSE-7: refusal check happens before content check', async () => {
      // Response has both refusal and null content -- refusal should be detected first
      const client = createMockClient(async () =>
        createMockCompletion({
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: null,
                refusal: 'Refused for safety reasons.',
              },
              finish_reason: 'stop',
            },
          ],
        }),
      );

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);

      try {
        await provider.generate(createPrompt(), createConfig());
        expect.fail('should have thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(ProviderError);
        // Should be a refusal error, not a no-content error
        expect((err as ProviderError).message).toContain('refused');
      }
    });

    test('OAI-PARSE-8: handles finish_reason "length" (truncated) with valid content', async () => {
      const client = createMockClient(async () =>
        createMockCompletion({
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: 'Partial output that was truncated...',
                refusal: null,
              },
              finish_reason: 'length',
            },
          ],
        }),
      );

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);
      const result = await provider.generate(createPrompt(), createConfig());

      // Truncated content is still valid -- the adapter returns what it received
      expect(result.content).toBe('Partial output that was truncated...');
    });

    test('OAI-PARSE-9: handles finish_reason "content_filter" with valid content', async () => {
      const client = createMockClient(async () =>
        createMockCompletion({
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: 'Filtered output.',
                refusal: null,
              },
              finish_reason: 'content_filter',
            },
          ],
        }),
      );

      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);
      const result = await provider.generate(createPrompt(), createConfig());

      // Content filter with valid content is still returned
      expect(result.content).toBe('Filtered output.');
    });
  });

  // ========================================================================
  // Boundary compliance
  // ========================================================================

  describe('Boundary Compliance', () => {
    test('OAI-BOUNDARY-1: ProviderResult contains no OpenAI SDK types', async () => {
      const client = createMockClient();
      const provider = new OpenAIProvider(client, TEST_MODEL_STRING, TEST_MODEL_REF);

      const result = await provider.generate(createPrompt(), createConfig());

      // Verify the result is plain domain types
      expect(typeof result.content).toBe('string');
      expect(typeof result.model.vendor).toBe('string');
      expect(typeof result.model.name).toBe('string');
      expect(typeof result.usage.inputTokens).toBe('number');
      expect(typeof result.usage.outputTokens).toBe('number');
      expect(typeof result.usage.latencyMs).toBe('number');
    });
  });
});
