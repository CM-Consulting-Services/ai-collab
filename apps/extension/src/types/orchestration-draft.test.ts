/**
 * WBS 13.4.x: Orchestration draft type tests
 */

import { describe, it, expect } from 'vitest';
import { toRequestDraft } from './orchestration-draft';
import type { OrchestrationRequestType } from '@ai-collab/protocol';

describe('OrchestrationRequestDraft', () => {
  describe('toRequestDraft', () => {
    it('should strip idempotencyKey and sessionId (13.4.x-draft-strip-system-fields)', () => {
      const request: OrchestrationRequestType = {
        sessionId: 'session-123',
        problemDescription: 'Test problem',
        idempotencyKey: 'test-key',
        workspaceContext: {
          files: [{ path: 'test.ts', content: 'test' }]
        }
      };

      const draft = toRequestDraft(request);

      // System fields should be stripped
      expect('idempotencyKey' in draft).toBe(false);
      expect('sessionId' in draft).toBe(false);

      // User fields should be preserved
      expect(draft.problemDescription).toBe('Test problem');
      expect(draft.workspaceContext).toEqual({
        files: [{ path: 'test.ts', content: 'test' }]
      });
    });

    it('should preserve all user-provided fields (13.4.x-draft-preserve-fields)', () => {
      const request: OrchestrationRequestType = {
        sessionId: 'session-123',
        problemDescription: 'Test problem',
        workspaceContext: {
          files: [{ path: 'test.ts', content: 'test' }]
        },
        modelConfig: {
          temperature: 0.7
        },
        providers: {
          plan: { vendor: 'anthropic', name: 'claude-3' }
        },
        flowPolicy: {
          allowConcurrentFlows: true
        }
      };

      const draft = toRequestDraft(request);

      expect(draft.problemDescription).toBe('Test problem');
      expect(draft.workspaceContext).toBeDefined();
      expect(draft.modelConfig).toEqual({ temperature: 0.7 });
      expect(draft.providers).toEqual({ plan: { vendor: 'anthropic', name: 'claude-3' } });
      expect(draft.flowPolicy).toEqual({ allowConcurrentFlows: true });
    });

    it('should handle minimal request (13.4.x-draft-minimal)', () => {
      const request: OrchestrationRequestType = {
        sessionId: 'session-123',
        problemDescription: 'Minimal problem'
      };

      const draft = toRequestDraft(request);

      expect(draft.problemDescription).toBe('Minimal problem');
      expect('sessionId' in draft).toBe(false);
      expect('idempotencyKey' in draft).toBe(false);
    });

    it('should not mutate original request (13.4.x-draft-immutable)', () => {
      const request: OrchestrationRequestType = {
        sessionId: 'session-123',
        problemDescription: 'Test problem',
        idempotencyKey: 'test-key'
      };

      const draft = toRequestDraft(request);

      // Original request should be unchanged
      expect(request.sessionId).toBe('session-123');
      expect(request.idempotencyKey).toBe('test-key');

      // Draft should not have system fields
      expect('sessionId' in draft).toBe(false);
      expect('idempotencyKey' in draft).toBe(false);
    });
  });
});
