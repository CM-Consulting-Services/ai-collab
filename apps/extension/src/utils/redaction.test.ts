import { describe, it, expect } from 'vitest';
import { redactForLogging } from './redaction.js';
import type { OrchestrationRequest } from '@ai-collab/protocol';

describe('redactForLogging (ORC-LOG-REDACT-1)', () => {
  it('should redact problem description and return byte count', () => {
    const request: OrchestrationRequest = {
      sessionId: 'sess-123',
      problemDescription: 'This is secret data that must not appear in logs',
      workspaceContext: {
        files: [],
        workspaceRoot: '/test'
      },
      modelConfig: { temperature: 0.7 }
    };

    const redacted = redactForLogging(request);

    // Should NOT contain the actual problem description
    expect(JSON.stringify(redacted)).not.toContain('secret data');
    expect(JSON.stringify(redacted)).not.toContain('must not appear');

    // Should contain byte count instead
    expect(redacted.problemDescriptionBytes).toBe(
      Buffer.byteLength('This is secret data that must not appear in logs', 'utf-8')
    );
  });

  it('should redact file contents and return byte count', () => {
    const request: OrchestrationRequest = {
      sessionId: 'sess-123',
      problemDescription: 'Problem',
      workspaceContext: {
        files: [
          { path: 'a.ts', content: 'secret file content', language: 'typescript' }
        ],
        workspaceRoot: '/test'
      }
    };

    const redacted = redactForLogging(request);

    // Should NOT contain the actual file content
    expect(JSON.stringify(redacted)).not.toContain('secret file content');

    // Should contain byte count
    expect(redacted.totalFileBytes).toBe(
      Buffer.byteLength('secret file content', 'utf-8')
    );
  });

  it('should include non-sensitive metadata', () => {
    const request: OrchestrationRequest = {
      sessionId: 'sess-123',
      problemDescription: 'Problem',
      workspaceContext: {
        files: [
          { path: 'a.ts', content: 'content1', language: 'typescript' },
          { path: 'b.ts', content: 'content2', language: 'typescript' }
        ],
        workspaceRoot: '/test'
      },
      modelConfig: { temperature: 0.7, maxTokens: 4000 },
      providers: {
        plan: { vendor: 'anthropic', name: 'claude' }
      },
      idempotencyKey: 'key-123',
      flowPolicy: 'full'
    };

    const redacted = redactForLogging(request);

    expect(redacted.sessionId).toBe('sess-123');
    expect(redacted.fileCount).toBe(2);
    expect(redacted.modelConfig).toEqual({ temperature: 0.7, maxTokens: 4000 });
    expect(redacted.providersCount).toBe(1);
    expect(redacted.hasIdempotencyKey).toBe(true);
    expect(redacted.flowPolicy).toBe('full');
  });

  it('should handle request without workspace context', () => {
    const request: OrchestrationRequest = {
      sessionId: 'sess-123',
      problemDescription: 'Problem'
    };

    const redacted = redactForLogging(request);

    expect(redacted.fileCount).toBe(0);
    expect(redacted.totalFileBytes).toBe(0);
  });

  it('should handle request without idempotency key', () => {
    const request: OrchestrationRequest = {
      sessionId: 'sess-123',
      problemDescription: 'Problem'
    };

    const redacted = redactForLogging(request);

    expect(redacted.hasIdempotencyKey).toBe(false);
  });

  it('should calculate bytes correctly for multi-byte characters', () => {
    const request: OrchestrationRequest = {
      sessionId: 'sess-123',
      problemDescription: '🚀 Unicode test 日本語',
      workspaceContext: {
        files: [],
        workspaceRoot: '/test'
      }
    };

    const redacted = redactForLogging(request);

    // Multi-byte characters should be counted correctly
    expect(redacted.problemDescriptionBytes).toBe(
      Buffer.byteLength('🚀 Unicode test 日本語', 'utf-8')
    );
    expect(redacted.problemDescriptionBytes).toBeGreaterThan(20); // More than char count
  });
});
