import { describe, it, expect } from 'vitest';
import { parseWebviewMessage } from './webview-message.js';

describe('parseWebviewMessage', () => {
  it('should parse valid selectContext message', () => {
    const result = parseWebviewMessage({ command: 'selectContext' });
    expect(result).toEqual({ command: 'selectContext' });
  });

  it('should parse valid submit message', () => {
    const result = parseWebviewMessage({
      command: 'submit',
      data: {
        problemDescription: 'Fix the bug',
        preset: 'balanced',
        idempotencyKey: '123e4567-e89b-12d3-a456-426614174000'
      }
    });

    if ('error' in result) {
      throw new Error(`Expected success but got error: ${result.error}`);
    }

    expect(result.command).toBe('submit');
    expect(result.data.problemDescription).toBe('Fix the bug');
    expect(result.data.preset).toBe('balanced');
    expect(result.data.idempotencyKey).toBe('123e4567-e89b-12d3-a456-426614174000');
  });

  it('should parse submit message without idempotency key', () => {
    const result = parseWebviewMessage({
      command: 'submit',
      data: {
        problemDescription: 'Fix the bug',
        preset: 'conservative'
      }
    });

    if ('error' in result) {
      throw new Error(`Expected success but got error: ${result.error}`);
    }

    expect(result.command).toBe('submit');
    expect(result.data.idempotencyKey).toBeUndefined();
  });

  it('should parse valid cancel message', () => {
    const result = parseWebviewMessage({ command: 'cancel' });
    expect(result).toEqual({ command: 'cancel' });
  });

  it('should reject non-object input', () => {
    const result = parseWebviewMessage('invalid');
    expect(result).toEqual({ error: 'Message must be an object' });
  });

  it('should reject null input', () => {
    const result = parseWebviewMessage(null);
    expect(result).toEqual({ error: 'Message must be an object' });
  });

  it('should reject message without command', () => {
    const result = parseWebviewMessage({ data: {} });
    expect(result).toEqual({ error: 'Message must have string command' });
  });

  it('should reject unknown command', () => {
    const result = parseWebviewMessage({ command: 'unknown' });
    expect(result).toEqual({ error: 'Unknown command: unknown' });
  });

  it('should reject submit without data', () => {
    const result = parseWebviewMessage({ command: 'submit' });
    expect(result).toEqual({ error: 'Submit message must have data object' });
  });

  it('should reject submit without problemDescription', () => {
    const result = parseWebviewMessage({
      command: 'submit',
      data: { preset: 'balanced' }
    });
    expect(result).toEqual({ error: 'Submit data must have problemDescription string' });
  });

  it('should reject submit without preset', () => {
    const result = parseWebviewMessage({
      command: 'submit',
      data: { problemDescription: 'Fix the bug' }
    });
    expect(result).toEqual({ error: 'Submit data must have preset string' });
  });

  it('should reject submit with invalid preset', () => {
    const result = parseWebviewMessage({
      command: 'submit',
      data: {
        problemDescription: 'Fix the bug',
        preset: 'invalid'
      }
    });
    expect(result).toEqual({ error: 'Invalid preset: invalid' });
  });

  it('should reject submit with non-string idempotency key', () => {
    const result = parseWebviewMessage({
      command: 'submit',
      data: {
        problemDescription: 'Fix the bug',
        preset: 'balanced',
        idempotencyKey: 123
      }
    });
    expect(result).toEqual({ error: 'Idempotency key must be string if provided' });
  });
});
