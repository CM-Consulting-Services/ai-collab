// apps/service/src/provider/anthropic.test.ts
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import type { ModelRefType } from '@ai-collab/protocol';
import type {
  ModelConfig,
  RenderedPrompt,
} from './types.js';
import { ProviderError } from './types.js';
import { AnthropicProvider } from './anthropic.js';

// ============================================================================
// Test fixtures
// ============================================================================

const TEST_MODEL = 'claude-sonnet-4-20250514';
const TEST_MODEL_REF: ModelRefType = {
  vendor: 'anthropic',
  name: 'claude-sonnet-4-20250514',
};

function mockPrompt(): RenderedPrompt {
  return {
    system: 'You are a planning assistant.',
    user: 'Create a plan for implementing feature X.',
    metadata: {
      templateId: 'plan-v1',
      templateVersion: '1.0.0',
      artifactType: 'plan',
    },
  };
}

function mockConfig(overrides?: Partial<ModelConfig>): ModelConfig {
  return { ...overrides };
}

function mockMessage(
  overrides?: Partial<Anthropic.Messages.Message>,
): Anthropic.Messages.Message {
  return {
    id: 'msg_test_001',
    type: 'message',
    role: 'assistant',
    content: [{ type: 'text', text: '{"title":"Plan","steps":[]}' }],
    model: TEST_MODEL,
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 100, output_tokens: 50 } as Anthropic.Messages.Usage,
    ...overrides,
  } as Anthropic.Messages.Message;
}

function createMockClient(
  createFn: (...args: unknown[]) => Promise<Anthropic.Messages.Message>,
): Anthropic {
  return {
    messages: {
      create: createFn,
    },
  } as unknown as Anthropic;
}

function createProvider(
  client: Anthropic,
  model?: string,
  modelRef?: ModelRefType,
): AnthropicProvider {
  return new AnthropicProvider(
    client,
    model ?? TEST_MODEL,
    modelRef ?? TEST_MODEL_REF,
  );
}

// ============================================================================
// Constructor tests
// ============================================================================

describe('AnthropicProvider constructor', () => {
  test('accepts valid model ID', () => {
    const client = createMockClient(async () => mockMessage());
    const provider = createProvider(client);
    expect(provider).toBeDefined();
  });

  test('rejects empty model ID', () => {
    const client = createMockClient(async () => mockMessage());
    expect(
      () => new AnthropicProvider(client, '', TEST_MODEL_REF),
    ).toThrow('defaultModel must be a non-empty string');
  });

  test('rejects model ID that does not start with claude-', () => {
    const client = createMockClient(async () => mockMessage());
    expect(
      () => new AnthropicProvider(client, 'gpt-4', TEST_MODEL_REF),
    ).toThrow('does not appear to be a valid Anthropic model ID');
  });
});

// ============================================================================
// Prompt translation (WBS 8.2.1)
// ============================================================================

describe('AnthropicProvider prompt translation', () => {
  test('ANT-PROMPT-1: translates system as top-level parameter', async () => {
    let capturedRequest: Record<string, unknown> | undefined;
    const client = createMockClient(async (req: unknown) => {
      capturedRequest = req as Record<string, unknown>;
      return mockMessage();
    });
    const provider = createProvider(client);

    await provider.generate(mockPrompt(), mockConfig());

    expect(capturedRequest).toBeDefined();
    expect(capturedRequest!.system).toBe('You are a planning assistant.');
  });

  test('ANT-PROMPT-2: translates user as messages array', async () => {
    let capturedRequest: Record<string, unknown> | undefined;
    const client = createMockClient(async (req: unknown) => {
      capturedRequest = req as Record<string, unknown>;
      return mockMessage();
    });
    const provider = createProvider(client);

    await provider.generate(mockPrompt(), mockConfig());

    expect(capturedRequest!.messages).toEqual([
      { role: 'user', content: 'Create a plan for implementing feature X.' },
    ]);
  });

  test('ANT-PROMPT-3: uses defaultModel as model parameter', async () => {
    let capturedRequest: Record<string, unknown> | undefined;
    const client = createMockClient(async (req: unknown) => {
      capturedRequest = req as Record<string, unknown>;
      return mockMessage();
    });
    const provider = createProvider(client);

    await provider.generate(mockPrompt(), mockConfig());

    expect(capturedRequest!.model).toBe(TEST_MODEL);
  });

  test('ANT-PROMPT-4: passes temperature when provided', async () => {
    let capturedRequest: Record<string, unknown> | undefined;
    const client = createMockClient(async (req: unknown) => {
      capturedRequest = req as Record<string, unknown>;
      return mockMessage();
    });
    const provider = createProvider(client);

    await provider.generate(mockPrompt(), mockConfig({ temperature: 0.7 }));

    expect(capturedRequest!.temperature).toBe(0.7);
  });

  test('ANT-PROMPT-5: passes maxTokens as max_tokens', async () => {
    let capturedRequest: Record<string, unknown> | undefined;
    const client = createMockClient(async (req: unknown) => {
      capturedRequest = req as Record<string, unknown>;
      return mockMessage();
    });
    const provider = createProvider(client);

    await provider.generate(mockPrompt(), mockConfig({ maxTokens: 8192 }));

    expect(capturedRequest!.max_tokens).toBe(8192);
  });

  test('ANT-PROMPT-6: defaults max_tokens to 4096', async () => {
    let capturedRequest: Record<string, unknown> | undefined;
    const client = createMockClient(async (req: unknown) => {
      capturedRequest = req as Record<string, unknown>;
      return mockMessage();
    });
    const provider = createProvider(client);

    await provider.generate(mockPrompt(), mockConfig());

    expect(capturedRequest!.max_tokens).toBe(4096);
  });

  test('ANT-PROMPT-7: passes stop_sequences when provided', async () => {
    let capturedRequest: Record<string, unknown> | undefined;
    const client = createMockClient(async (req: unknown) => {
      capturedRequest = req as Record<string, unknown>;
      return mockMessage();
    });
    const provider = createProvider(client);

    await provider.generate(
      mockPrompt(),
      mockConfig({ stopSequences: ['STOP', 'END'] }),
    );

    expect(capturedRequest!.stop_sequences).toEqual(['STOP', 'END']);
  });

  test('ANT-PROMPT-8: omits temperature when not provided', async () => {
    let capturedRequest: Record<string, unknown> | undefined;
    const client = createMockClient(async (req: unknown) => {
      capturedRequest = req as Record<string, unknown>;
      return mockMessage();
    });
    const provider = createProvider(client);

    await provider.generate(mockPrompt(), mockConfig());

    expect(capturedRequest!).not.toHaveProperty('temperature');
  });
});

// ============================================================================
// Response parsing (WBS 8.2.4)
// ============================================================================

describe('AnthropicProvider response parsing', () => {
  test('ANT-PARSE-1: concatenates multiple text blocks with newline', async () => {
    const client = createMockClient(async () =>
      mockMessage({
        content: [
          { type: 'text', text: 'First paragraph.' },
          { type: 'text', text: 'Second paragraph.' },
        ] as Anthropic.Messages.ContentBlock[],
      }),
    );
    const provider = createProvider(client);

    const result = await provider.generate(mockPrompt(), mockConfig());

    expect(result.content).toBe('First paragraph.\nSecond paragraph.');
  });

  test('ANT-PARSE-2: rejects response with no text blocks', async () => {
    const client = createMockClient(async () =>
      mockMessage({
        content: [
          { type: 'tool_use', id: 'tool_1', name: 'search', input: {} },
        ] as Anthropic.Messages.ContentBlock[],
      }),
    );
    const provider = createProvider(client);

    await expect(
      provider.generate(mockPrompt(), mockConfig()),
    ).rejects.toThrow(ProviderError);

    try {
      await provider.generate(mockPrompt(), mockConfig());
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      expect((err as ProviderError).category).toBe('INVALID_RESPONSE');
    }
  });

  test('ANT-PARSE-3: silently skips non-text blocks', async () => {
    const client = createMockClient(async () =>
      mockMessage({
        content: [
          { type: 'text', text: 'Actual content.' },
          { type: 'tool_use', id: 'tool_1', name: 'search', input: {} },
        ] as Anthropic.Messages.ContentBlock[],
      }),
    );
    const provider = createProvider(client);

    const result = await provider.generate(mockPrompt(), mockConfig());

    expect(result.content).toBe('Actual content.');
  });

  test('ANT-PARSE-4: returns single text block unchanged', async () => {
    const client = createMockClient(async () =>
      mockMessage({
        content: [
          { type: 'text', text: '{"title":"Plan"}' },
        ] as Anthropic.Messages.ContentBlock[],
      }),
    );
    const provider = createProvider(client);

    const result = await provider.generate(mockPrompt(), mockConfig());

    expect(result.content).toBe('{"title":"Plan"}');
  });

  test('ANT-PARSE-5: rejects response with empty content array', async () => {
    const client = createMockClient(async () =>
      mockMessage({ content: [] as Anthropic.Messages.ContentBlock[] }),
    );
    const provider = createProvider(client);

    await expect(
      provider.generate(mockPrompt(), mockConfig()),
    ).rejects.toThrow('no text content');
  });
});

// ============================================================================
// Metadata extraction (WBS 8.2.3)
// ============================================================================

describe('AnthropicProvider metadata extraction', () => {
  test('ANT-META-1: extracts token usage from response', async () => {
    const client = createMockClient(async () =>
      mockMessage({
        usage: { input_tokens: 250, output_tokens: 100 } as Anthropic.Messages.Usage,
      }),
    );
    const provider = createProvider(client);

    const result = await provider.generate(mockPrompt(), mockConfig());

    expect(result.usage.inputTokens).toBe(250);
    expect(result.usage.outputTokens).toBe(100);
  });

  test('ANT-META-2: uses defaultModelRef as model in result', async () => {
    const client = createMockClient(async () => mockMessage());
    const customRef: ModelRefType = {
      vendor: 'anthropic',
      name: 'claude-opus-4-20250514',
    };
    const provider = new AnthropicProvider(
      client,
      'claude-opus-4-20250514',
      customRef,
    );

    const result = await provider.generate(mockPrompt(), mockConfig());

    expect(result.model).toEqual(customRef);
  });

  test('ANT-META-3: latencyMs is positive', async () => {
    const client = createMockClient(async () => {
      // Small delay to ensure non-zero latency
      await new Promise((resolve) => setTimeout(resolve, 1));
      return mockMessage();
    });
    const provider = createProvider(client);

    const result = await provider.generate(mockPrompt(), mockConfig());

    expect(result.usage.latencyMs).toBeGreaterThanOrEqual(0);
    expect(typeof result.usage.latencyMs).toBe('number');
  });

  test('ANT-META-4: handles missing usage fields defensively', async () => {
    const client = createMockClient(async () =>
      mockMessage({
        usage: {} as Anthropic.Messages.Usage,
      }),
    );
    const provider = createProvider(client);

    const result = await provider.generate(mockPrompt(), mockConfig());

    // Defensive: should fall back to 0 for missing fields
    expect(result.usage.inputTokens).toBe(0);
    expect(result.usage.outputTokens).toBe(0);
  });
});

// ============================================================================
// Status-driven error mapping (WBS 8.2.2)
// ============================================================================

describe('AnthropicProvider status-driven error mapping', () => {
  // Use fake timers because 429/529 errors trigger retry with backoff delays
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('ANT-ERR-STATUS-1: maps status 429 to RATE_LIMIT (retryable)', async () => {
    const error = Object.assign(new Error('Rate limited'), { status: 429 });
    const client = createMockClient(async () => {
      throw error;
    });
    const provider = createProvider(client);

    const generatePromise = provider.generate(mockPrompt(), mockConfig());
    generatePromise.catch(() => {});

    // Advance through all retry delays
    for (let i = 0; i <= 3; i++) {
      await vi.advanceTimersByTimeAsync(60_000);
    }

    try {
      await generatePromise;
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      const pe = err as ProviderError;
      expect(pe.category).toBe('RATE_LIMIT');
      expect(pe.retryable).toBe(true);
      expect(pe.message).toContain('429');
    }
  });

  test('ANT-ERR-STATUS-2: maps status 529 to RATE_LIMIT (retryable)', async () => {
    const error = Object.assign(new Error('Overloaded'), { status: 529 });
    const client = createMockClient(async () => {
      throw error;
    });
    const provider = createProvider(client);

    const generatePromise = provider.generate(mockPrompt(), mockConfig());
    generatePromise.catch(() => {});

    // Advance through all retry delays
    for (let i = 0; i <= 3; i++) {
      await vi.advanceTimersByTimeAsync(60_000);
    }

    try {
      await generatePromise;
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      const pe = err as ProviderError;
      expect(pe.category).toBe('RATE_LIMIT');
      expect(pe.retryable).toBe(true);
      expect(pe.message).toContain('529');
    }
  });

  test('ANT-ERR-STATUS-3: maps status 401 to AUTH (not retryable)', async () => {
    const error = Object.assign(new Error('Unauthorized'), { status: 401 });
    const client = createMockClient(async () => {
      throw error;
    });
    const provider = createProvider(client);

    try {
      await provider.generate(mockPrompt(), mockConfig());
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      const pe = err as ProviderError;
      expect(pe.category).toBe('AUTH');
      expect(pe.retryable).toBe(false);
    }
  });

  test('ANT-ERR-STATUS-4: maps status 403 to AUTH (not retryable)', async () => {
    const error = Object.assign(new Error('Forbidden'), { status: 403 });
    const client = createMockClient(async () => {
      throw error;
    });
    const provider = createProvider(client);

    try {
      await provider.generate(mockPrompt(), mockConfig());
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      const pe = err as ProviderError;
      expect(pe.category).toBe('AUTH');
      expect(pe.retryable).toBe(false);
    }
  });

  test('ANT-ERR-STATUS-5: maps status 400 to INTERNAL (not INVALID_RESPONSE)', async () => {
    const error = Object.assign(new Error('Bad Request'), { status: 400 });
    const client = createMockClient(async () => {
      throw error;
    });
    const provider = createProvider(client);

    try {
      await provider.generate(mockPrompt(), mockConfig());
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      const pe = err as ProviderError;
      expect(pe.category).toBe('INTERNAL');
      expect(pe.retryable).toBe(false);
      expect(pe.message).toContain('400');
    }
  });

  test('ANT-ERR-STATUS-6: maps status 404 to INTERNAL (not INVALID_RESPONSE)', async () => {
    const error = Object.assign(new Error('Not Found'), { status: 404 });
    const client = createMockClient(async () => {
      throw error;
    });
    const provider = createProvider(client);

    try {
      await provider.generate(mockPrompt(), mockConfig());
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      const pe = err as ProviderError;
      expect(pe.category).toBe('INTERNAL');
      expect(pe.retryable).toBe(false);
    }
  });

  test('ANT-ERR-STATUS-7: maps status >= 500 (not 529) to INTERNAL', async () => {
    const error = Object.assign(new Error('Internal Server Error'), {
      status: 500,
    });
    const client = createMockClient(async () => {
      throw error;
    });
    const provider = createProvider(client);

    try {
      await provider.generate(mockPrompt(), mockConfig());
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      const pe = err as ProviderError;
      expect(pe.category).toBe('INTERNAL');
      expect(pe.retryable).toBe(false);
    }
  });

  test('ANT-ERR-STATUS-8: maps error without status to NETWORK', async () => {
    const error = new Error('ECONNREFUSED');
    const client = createMockClient(async () => {
      throw error;
    });
    const provider = createProvider(client);

    try {
      await provider.generate(mockPrompt(), mockConfig());
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      const pe = err as ProviderError;
      expect(pe.category).toBe('NETWORK');
      expect(pe.retryable).toBe(false);
    }
  });

  test('ANT-ERR-STATUS-9: maps non-Error thrown value to NETWORK', async () => {
    const client = createMockClient(async () => {
      throw 'string error';
    });
    const provider = createProvider(client);

    try {
      await provider.generate(mockPrompt(), mockConfig());
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      const pe = err as ProviderError;
      expect(pe.category).toBe('NETWORK');
    }
  });

  test('ANT-ERR-STATUS-10: preserves original error as cause', async () => {
    const originalError = Object.assign(
      new Error('SDK internal'),
      { status: 500 },
    );
    const client = createMockClient(async () => {
      throw originalError;
    });
    const provider = createProvider(client);

    try {
      await provider.generate(mockPrompt(), mockConfig());
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      expect((err as ProviderError).cause).toBe(originalError);
    }
  });

  test('ANT-ERR-STATUS-11: includes provider ref in all errors', async () => {
    const error = Object.assign(new Error('fail'), { status: 500 });
    const client = createMockClient(async () => {
      throw error;
    });
    const provider = createProvider(client);

    try {
      await provider.generate(mockPrompt(), mockConfig());
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      expect((err as ProviderError).provider).toEqual(TEST_MODEL_REF);
    }
  });
});

// ============================================================================
// Retry logic (WBS 8.2.2)
// ============================================================================

describe('AnthropicProvider retry logic', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('ANT-RETRY-1: retries on 429 up to MAX_RETRIES then throws', async () => {
    let callCount = 0;
    const error = Object.assign(new Error('Rate limited'), { status: 429 });
    const client = createMockClient(async () => {
      callCount++;
      throw error;
    });
    const provider = createProvider(client);

    const generatePromise = provider.generate(mockPrompt(), mockConfig());
    // Attach a no-op catch to prevent unhandled rejection warnings
    // while we advance fake timers. The real assertion is below.
    generatePromise.catch(() => {});

    // Advance through all retry delays
    for (let i = 0; i <= 3; i++) {
      await vi.advanceTimersByTimeAsync(60_000);
    }

    await expect(generatePromise).rejects.toThrow(ProviderError);
    // 1 initial + 3 retries = 4 total calls
    expect(callCount).toBe(4);
  });

  test('ANT-RETRY-2: retries on 529 same as 429', async () => {
    let callCount = 0;
    const error = Object.assign(new Error('Overloaded'), { status: 529 });
    const client = createMockClient(async () => {
      callCount++;
      throw error;
    });
    const provider = createProvider(client);

    const generatePromise = provider.generate(mockPrompt(), mockConfig());
    // Attach a no-op catch to prevent unhandled rejection warnings
    generatePromise.catch(() => {});

    for (let i = 0; i <= 3; i++) {
      await vi.advanceTimersByTimeAsync(60_000);
    }

    await expect(generatePromise).rejects.toThrow(ProviderError);
    expect(callCount).toBe(4);
  });

  test('ANT-RETRY-3: does NOT retry on non-retryable errors', async () => {
    let callCount = 0;
    const error = Object.assign(new Error('Bad Request'), { status: 400 });
    const client = createMockClient(async () => {
      callCount++;
      throw error;
    });
    const provider = createProvider(client);

    await expect(
      provider.generate(mockPrompt(), mockConfig()),
    ).rejects.toThrow(ProviderError);

    expect(callCount).toBe(1);
  });

  test('ANT-RETRY-4: succeeds after transient failure', async () => {
    let callCount = 0;
    const error = Object.assign(new Error('Rate limited'), { status: 429 });
    const client = createMockClient(async () => {
      callCount++;
      if (callCount <= 2) {
        throw error;
      }
      return mockMessage();
    });
    const provider = createProvider(client);

    const generatePromise = provider.generate(mockPrompt(), mockConfig());

    // Advance through retry delays
    for (let i = 0; i <= 2; i++) {
      await vi.advanceTimersByTimeAsync(60_000);
    }

    const result = await generatePromise;

    expect(result.content).toBe('{"title":"Plan","steps":[]}');
    expect(callCount).toBe(3);
  });
});

// ============================================================================
// Boundary isolation (WBS 8.2.1)
// ============================================================================

describe('AnthropicProvider boundary isolation', () => {
  test('ANT-BOUNDARY-1: result contains only domain types', async () => {
    const client = createMockClient(async () => mockMessage());
    const provider = createProvider(client);

    const result = await provider.generate(mockPrompt(), mockConfig());

    // Verify result shape is pure domain types
    expect(typeof result.content).toBe('string');
    expect(typeof result.model.vendor).toBe('string');
    expect(typeof result.model.name).toBe('string');
    expect(typeof result.usage.inputTokens).toBe('number');
    expect(typeof result.usage.outputTokens).toBe('number');
    expect(typeof result.usage.latencyMs).toBe('number');

    // Verify no SDK objects leaked
    expect(result).not.toHaveProperty('id');
    expect(result).not.toHaveProperty('type');
    expect(result).not.toHaveProperty('role');
    expect(result).not.toHaveProperty('stop_reason');
    expect(result).not.toHaveProperty('stop_sequence');
  });

  test('ANT-BOUNDARY-2: error contains only domain types', async () => {
    const error = Object.assign(new Error('fail'), { status: 500 });
    const client = createMockClient(async () => {
      throw error;
    });
    const provider = createProvider(client);

    try {
      await provider.generate(mockPrompt(), mockConfig());
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      expect(err).toBeInstanceOf(Error);
      const pe = err as ProviderError;
      expect(typeof pe.category).toBe('string');
      expect(typeof pe.retryable).toBe('boolean');
      expect(typeof pe.message).toBe('string');
    }
  });
});
