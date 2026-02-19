// apps/service/src/orchestration/redaction.test.ts
import { describe, test, expect } from 'vitest';
import type { WorkspaceFile } from '@ai-collab/prompts';
import { redactContext, DEFAULT_REDACTION_PATTERNS } from './redaction.js';
import type { RedactionPattern } from './types.js';

// ============================================================================
// Test fixtures
// ============================================================================

function mockFile(
  path: string,
  content: string,
  redacted = false,
): WorkspaceFile {
  return { path, content, redacted };
}

// ============================================================================
// AWS key detection
// ============================================================================

describe('redactContext() AWS key detection', () => {
  test('RED-1: redacts AWS access key IDs', () => {
    const files = [
      mockFile('config.ts', 'const key = "AKIAIOSFODNN7EXAMPLE";'),
    ];
    const result = redactContext(files);

    expect(result.files[0].content).toContain('[REDACTED]');
    expect(result.files[0].content).not.toContain('AKIAIOSFODNN7EXAMPLE');
    expect(result.redactionCount).toBeGreaterThanOrEqual(1);
  });

  test('RED-2: redacts AWS secret access key assignments', () => {
    const files = [
      mockFile(
        '.env',
        'aws_secret_access_key = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"',
      ),
    ];
    const result = redactContext(files);

    expect(result.files[0].content).toContain('[REDACTED]');
    expect(result.files[0].content).not.toContain('wJalrXUtnFEMI');
    expect(result.redactionCount).toBeGreaterThanOrEqual(1);
  });
});

// ============================================================================
// API key detection (Anthropic, OpenAI)
// ============================================================================

describe('redactContext() API key detection', () => {
  test('RED-3: redacts Anthropic API keys (sk-ant- prefix)', () => {
    const files = [
      mockFile(
        '.env',
        'ANTHROPIC_API_KEY=sk-ant-api03-XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX',
      ),
    ];
    const result = redactContext(files);

    expect(result.files[0].content).toContain('[REDACTED]');
    expect(result.files[0].content).not.toContain('sk-ant-api03');
    expect(result.redactionCount).toBeGreaterThanOrEqual(1);
  });

  test('RED-4: redacts OpenAI API keys (sk- prefix, not sk-ant-)', () => {
    const files = [
      mockFile(
        'config.ts',
        'const apiKey = "sk-aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789abcdefghijklm";',
      ),
    ];
    const result = redactContext(files);

    expect(result.files[0].content).toContain('[REDACTED]');
    expect(result.files[0].content).not.toContain(
      'sk-aBcDeFgHiJkLmNoPqRsTuVwXyZ',
    );
    expect(result.redactionCount).toBeGreaterThanOrEqual(1);
  });
});

// ============================================================================
// Bearer token and connection string detection
// ============================================================================

describe('redactContext() bearer token and connection string detection', () => {
  test('RED-5: redacts Bearer tokens', () => {
    const files = [
      mockFile(
        'api.ts',
        'headers: { Authorization: "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U" }',
      ),
    ];
    const result = redactContext(files);

    expect(result.files[0].content).toContain('[REDACTED]');
    expect(result.files[0].content).not.toContain('eyJhbGciOiJIUzI1NiI');
    expect(result.redactionCount).toBeGreaterThanOrEqual(1);
  });

  test('RED-6: redacts database connection strings', () => {
    const files = [
      mockFile(
        '.env',
        'DATABASE_URL=postgresql://admin:s3cretP@ssword@db.example.com:5432/mydb',
      ),
    ];
    const result = redactContext(files);

    expect(result.files[0].content).toContain('[REDACTED]');
    expect(result.files[0].content).not.toContain('s3cretP@ssword');
    expect(result.redactionCount).toBeGreaterThanOrEqual(1);
  });
});

// ============================================================================
// Private key and GitHub token detection
// ============================================================================

describe('redactContext() private key and GitHub token detection', () => {
  test('RED-7: redacts PEM private keys', () => {
    const pemKey =
      '-----BEGIN RSA PRIVATE KEY-----\nMIIBogIBAAJBALRiMLAFJNDIPsR...\n-----END RSA PRIVATE KEY-----';
    const files = [mockFile('key.pem', pemKey)];
    const result = redactContext(files);

    expect(result.files[0].content).toContain('[REDACTED]');
    expect(result.files[0].content).not.toContain('MIIBogIBAAJBALRiMLAFJN');
    expect(result.redactionCount).toBeGreaterThanOrEqual(1);
  });

  test('RED-8: redacts GitHub personal access tokens', () => {
    const files = [
      mockFile(
        '.env',
        'GITHUB_TOKEN=ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmno',
      ),
    ];
    const result = redactContext(files);

    expect(result.files[0].content).toContain('[REDACTED]');
    expect(result.files[0].content).not.toContain('ghp_ABCDEFGHIJ');
    expect(result.redactionCount).toBeGreaterThanOrEqual(1);
  });
});

// ============================================================================
// Redaction count accuracy
// ============================================================================

describe('redactContext() redaction count', () => {
  test('RED-9: counts multiple redactions across files', () => {
    const files = [
      mockFile('.env', 'KEY1=sk-ant-api03-AAAAAAAAAAAAAAAAAAAAAAAAAAAA'),
      mockFile('config.ts', 'const key = "AKIAIOSFODNN7EXAMPLE";'),
    ];
    const result = redactContext(files);

    expect(result.redactionCount).toBeGreaterThanOrEqual(2);
  });

  test('RED-9b: count is zero when no secrets found', () => {
    const files = [mockFile('hello.ts', 'console.log("Hello, world!");')];
    const result = redactContext(files);

    expect(result.redactionCount).toBe(0);
  });
});

// ============================================================================
// Non-secret preservation
// ============================================================================

describe('redactContext() non-secret preservation', () => {
  test('RED-10: preserves normal code content', () => {
    const code = `
export function calculateTotal(items: Item[]): number {
  return items.reduce((sum, item) => sum + item.price * item.quantity, 0);
}
`;
    const files = [mockFile('math.ts', code)];
    const result = redactContext(files);

    expect(result.files[0].content).toBe(code);
    expect(result.redactionCount).toBe(0);
  });

  test('RED-11: preserves file metadata (path, language)', () => {
    const files: WorkspaceFile[] = [
      {
        path: 'src/app.ts',
        content: 'console.log("safe");',
        redacted: false,
        language: 'typescript',
      },
    ];
    const result = redactContext(files);

    expect(result.files[0].path).toBe('src/app.ts');
    expect(result.files[0].language).toBe('typescript');
  });
});

// ============================================================================
// False positive tests (high-confidence bias)
// ============================================================================

describe('redactContext() false positive avoidance', () => {
  test('RED-FP-1: preserves short prefix examples in documentation', () => {
    const files = [
      mockFile('readme.md', 'Use the `sk-` prefix for API keys.'),
    ];
    const result = redactContext(files);

    // "sk-" alone is too short to match the 40+ char requirement for OpenAI keys
    expect(result.files[0].content).toContain('sk-');
    expect(result.redactionCount).toBe(0);
  });

  test('RED-FP-2: preserves test fixture placeholders', () => {
    const files = [
      mockFile(
        'test-config.ts',
        'const testApiKey = "test-secret-12345";',
      ),
    ];
    const result = redactContext(files);

    // "test-" prefix exclusion in api-key-assignment pattern
    expect(result.files[0].content).toContain('test-secret-12345');
    expect(result.redactionCount).toBe(0);
  });

  test('RED-FP-3: preserves placeholder instructions', () => {
    const files = [
      mockFile('.env.example', 'API_KEY=YOUR_API_KEY_HERE'),
    ];
    const result = redactContext(files);

    // "YOUR_" prefix exclusion in api-key-assignment pattern
    expect(result.files[0].content).toContain('YOUR_API_KEY_HERE');
    expect(result.redactionCount).toBe(0);
  });

  test('RED-FP-4: preserves short connection string examples', () => {
    const files = [
      mockFile(
        'docs.md',
        'Format: `postgresql://user:pwd@host/db` where pwd is your password',
      ),
    ];
    const result = redactContext(files);

    // "pwd" is only 3 chars, below 8-char minimum for uri-password pattern
    expect(result.files[0].content).toContain('user:pwd@');
    expect(result.redactionCount).toBe(0);
  });
});

// ============================================================================
// Redacted flag behavior
// ============================================================================

describe('redactContext() redacted flag', () => {
  test('RED-13: sets redacted to true on all output files', () => {
    const files = [
      mockFile('a.ts', 'clean code', false),
      mockFile('b.ts', 'more clean code', false),
    ];
    const result = redactContext(files);

    for (const file of result.files) {
      expect(file.redacted).toBe(true);
    }
  });

  test('RED-14: handles empty file array', () => {
    const result = redactContext([]);

    expect(result.files).toEqual([]);
    expect(result.redactionCount).toBe(0);
  });
});

// ============================================================================
// Custom patterns
// ============================================================================

describe('redactContext() custom patterns', () => {
  test('RED-CUSTOM-1: accepts custom patterns replacing defaults', () => {
    const customPatterns: RedactionPattern[] = [
      { name: 'custom-token', pattern: /CUSTOM-[A-Z]{10}/g },
    ];
    const files = [mockFile('config.ts', 'token = "CUSTOM-ABCDEFGHIJ"')];
    const result = redactContext(files, { patterns: customPatterns });

    expect(result.files[0].content).toContain('[REDACTED]');
    expect(result.files[0].content).not.toContain('CUSTOM-ABCDEFGHIJ');
    expect(result.redactionCount).toBe(1);
  });

  test('RED-CUSTOM-2: custom patterns do not include default patterns', () => {
    const customPatterns: RedactionPattern[] = [
      { name: 'custom-only', pattern: /ONLY_THIS/g },
    ];
    const files = [
      mockFile(
        '.env',
        'ANTHROPIC_API_KEY=sk-ant-api03-XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX',
      ),
    ];
    const result = redactContext(files, { patterns: customPatterns });

    // Default pattern should NOT fire when custom patterns provided
    expect(result.files[0].content).toContain('sk-ant-api03');
    expect(result.redactionCount).toBe(0);
  });
});

// ============================================================================
// Immutability
// ============================================================================

describe('redactContext() immutability', () => {
  test('RED-15: does not mutate input files', () => {
    const originalContent =
      'api_key = "realLongSecretValueAtLeast20Chars123456789"';
    const files = [mockFile('config.ts', originalContent)];

    redactContext(files);

    expect(files[0].content).toBe(originalContent);
    expect(files[0].redacted).toBe(false);
  });
});

// ============================================================================
// Default patterns existence and properties
// ============================================================================

describe('DEFAULT_REDACTION_PATTERNS', () => {
  test('RED-PATTERNS-1: has expected number of default patterns', () => {
    expect(DEFAULT_REDACTION_PATTERNS.length).toBeGreaterThanOrEqual(10);
  });

  test('RED-PATTERNS-2: all default patterns have global flag', () => {
    for (const { pattern } of DEFAULT_REDACTION_PATTERNS) {
      expect(pattern.flags).toContain('g');
    }
  });

  test('RED-PATTERNS-3: all default patterns have a name', () => {
    for (const { name } of DEFAULT_REDACTION_PATTERNS) {
      expect(name.length).toBeGreaterThan(0);
    }
  });
});
