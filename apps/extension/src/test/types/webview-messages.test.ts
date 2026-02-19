import { describe, it, expect } from 'vitest';
import { validateWebviewMessage } from '../../types/webview-messages';

describe('validateWebviewMessage', () => {
  describe('valid messages', () => {
    it('should validate closeSession message', () => {
      const msg = { type: 'closeSession', sessionId: 'session-123' };
      expect(validateWebviewMessage(msg)).toBe(true);
    });

    it('should validate refresh message', () => {
      const msg = { type: 'refresh' };
      expect(validateWebviewMessage(msg)).toBe(true);
    });

    it('should validate openArtifact message', () => {
      const msg = { type: 'openArtifact', artifactId: 'artifact-456' };
      expect(validateWebviewMessage(msg)).toBe(true);
    });

    // WBS 13.4.x: Re-orchestration message
    it('should validate reOrchestrate message (13.4.x-msg-reorchestrate)', () => {
      const msg = { type: 'reOrchestrate', flowId: 'flow-789' };
      expect(validateWebviewMessage(msg)).toBe(true);
    });
  });

  describe('invalid messages', () => {
    it('should reject null', () => {
      expect(validateWebviewMessage(null)).toBe(false);
    });

    it('should reject undefined', () => {
      expect(validateWebviewMessage(undefined)).toBe(false);
    });

    it('should reject non-object', () => {
      expect(validateWebviewMessage('string')).toBe(false);
      expect(validateWebviewMessage(123)).toBe(false);
      expect(validateWebviewMessage(true)).toBe(false);
    });

    it('should reject message with unknown type', () => {
      const msg = { type: 'unknown' };
      expect(validateWebviewMessage(msg)).toBe(false);
    });

    it('should reject closeSession without sessionId', () => {
      const msg = { type: 'closeSession' };
      expect(validateWebviewMessage(msg)).toBe(false);
    });

    it('should reject closeSession with non-string sessionId', () => {
      const msg = { type: 'closeSession', sessionId: 123 };
      expect(validateWebviewMessage(msg)).toBe(false);
    });

    it('should reject openArtifact without artifactId', () => {
      const msg = { type: 'openArtifact' };
      expect(validateWebviewMessage(msg)).toBe(false);
    });

    it('should reject openArtifact with non-string artifactId', () => {
      const msg = { type: 'openArtifact', artifactId: 123 };
      expect(validateWebviewMessage(msg)).toBe(false);
    });

    it('should reject messages with unknown fields (security: UF-4)', () => {
      const msg = { type: 'refresh', extraField: 'malicious' };
      expect(validateWebviewMessage(msg)).toBe(false);
    });

    it('should reject closeSession with extra fields', () => {
      const msg = { type: 'closeSession', sessionId: 'session-123', extraField: 'bad' };
      expect(validateWebviewMessage(msg)).toBe(false);
    });

    it('should reject openArtifact with extra fields', () => {
      const msg = { type: 'openArtifact', artifactId: 'artifact-456', extraField: 'bad' };
      expect(validateWebviewMessage(msg)).toBe(false);
    });

    // WBS 13.4.x: Re-orchestration message validation
    it('should reject reOrchestrate without flowId (13.4.x-msg-no-flow-id)', () => {
      const msg = { type: 'reOrchestrate' };
      expect(validateWebviewMessage(msg)).toBe(false);
    });

    it('should reject reOrchestrate with non-string flowId (13.4.x-msg-invalid-flow-id)', () => {
      const msg = { type: 'reOrchestrate', flowId: 123 };
      expect(validateWebviewMessage(msg)).toBe(false);
    });

    it('should reject reOrchestrate with extra fields (13.4.x-msg-extra-fields)', () => {
      const msg = { type: 'reOrchestrate', flowId: 'flow-789', extraField: 'bad' };
      expect(validateWebviewMessage(msg)).toBe(false);
    });
  });
});
