// apps/service/src/provider/budget.test.ts
import { describe, test, expect } from 'vitest';
import {
  BudgetGuard,
  BudgetExceededError,
  DEFAULT_BUDGET_CONFIG,
} from './budget.js';

describe('BudgetExceededError', () => {
  test('BUDGET-ERR-1: is instanceof Error', () => {
    const err = new BudgetExceededError('maxOutputTokensPerCall', 16384, 20000);
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(BudgetExceededError);
  });

  test('BUDGET-ERR-2: carries resource, limit, and actual', () => {
    const err = new BudgetExceededError('maxTotalRetries', 6, 7);
    expect(err.resource).toBe('maxTotalRetries');
    expect(err.limit).toBe(6);
    expect(err.actual).toBe(7);
    expect(err.name).toBe('BudgetExceededError');
  });

  test('BUDGET-ERR-3: message is descriptive', () => {
    const err = new BudgetExceededError('maxOutputTokensPerCall', 16384, 20000);
    expect(err.message).toContain('Budget exceeded');
    expect(err.message).toContain('16384');
    expect(err.message).toContain('20000');
  });
});

describe('BudgetGuard', () => {
  // ========================================================================
  // Token budget
  // ========================================================================

  test('BUDGET-1: passes config within token budget', () => {
    const guard = new BudgetGuard();
    expect(() => guard.check({ maxTokens: 4096 })).not.toThrow();
    expect(() => guard.check({ maxTokens: 16384 })).not.toThrow();
  });

  test('BUDGET-2: rejects config exceeding token budget', () => {
    const guard = new BudgetGuard();
    expect(() => guard.check({ maxTokens: 16385 })).toThrow(
      BudgetExceededError,
    );

    try {
      guard.check({ maxTokens: 20000 });
    } catch (err) {
      expect(err).toBeInstanceOf(BudgetExceededError);
      expect((err as BudgetExceededError).resource).toBe('maxOutputTokensPerCall');
      expect((err as BudgetExceededError).limit).toBe(16384);
      expect((err as BudgetExceededError).actual).toBe(20000);
    }
  });

  test('BUDGET-3: passes config with no maxTokens (undefined)', () => {
    const guard = new BudgetGuard();
    expect(() => guard.check({})).not.toThrow();
    expect(() => guard.check({ temperature: 0.7 })).not.toThrow();
  });

  test('BUDGET-4: custom token limit is respected', () => {
    const guard = new BudgetGuard({ maxOutputTokensPerCall: 1000 });
    expect(() => guard.check({ maxTokens: 1000 })).not.toThrow();
    expect(() => guard.check({ maxTokens: 1001 })).toThrow(
      BudgetExceededError,
    );
  });

  // ========================================================================
  // Retry budget
  // ========================================================================

  test('BUDGET-5: allows attempts within retry budget', () => {
    const guard = new BudgetGuard();
    // Default max is 6
    for (let i = 0; i < 6; i++) {
      expect(() => guard.recordAttempt()).not.toThrow();
    }
  });

  test('BUDGET-6: rejects attempt exceeding retry budget', () => {
    const guard = new BudgetGuard();
    // Record 6 attempts (within budget)
    for (let i = 0; i < 6; i++) {
      guard.recordAttempt();
    }
    // 7th attempt exceeds budget
    expect(() => guard.recordAttempt()).toThrow(BudgetExceededError);

    const guard2 = new BudgetGuard();
    for (let i = 0; i < 6; i++) {
      guard2.recordAttempt();
    }
    try {
      guard2.recordAttempt();
    } catch (err) {
      expect(err).toBeInstanceOf(BudgetExceededError);
      expect((err as BudgetExceededError).resource).toBe('maxTotalRetries');
      expect((err as BudgetExceededError).limit).toBe(6);
      expect((err as BudgetExceededError).actual).toBe(7);
    }
  });

  test('BUDGET-7: custom retry limit is respected', () => {
    const guard = new BudgetGuard({ maxTotalRetries: 2 });
    guard.recordAttempt();
    guard.recordAttempt();
    expect(() => guard.recordAttempt()).toThrow(BudgetExceededError);
  });

  // ========================================================================
  // Reset
  // ========================================================================

  test('BUDGET-8: resetAttempts clears attempt count', () => {
    const guard = new BudgetGuard({ maxTotalRetries: 2 });
    guard.recordAttempt();
    guard.recordAttempt();
    guard.resetAttempts();
    expect(() => guard.recordAttempt()).not.toThrow();
  });

  // ========================================================================
  // Diagnostics
  // ========================================================================

  test('BUDGET-9: attempts returns current count', () => {
    const guard = new BudgetGuard();
    expect(guard.attempts).toBe(0);
    guard.recordAttempt();
    expect(guard.attempts).toBe(1);
  });

  test('BUDGET-10: budgetConfig returns configuration', () => {
    const guard = new BudgetGuard({
      maxOutputTokensPerCall: 8192,
      maxTotalRetries: 3,
    });
    expect(guard.budgetConfig).toEqual({
      maxOutputTokensPerCall: 8192,
      maxTotalRetries: 3,
    });
  });

  test('BUDGET-11: default config matches WBS specification', () => {
    expect(DEFAULT_BUDGET_CONFIG.maxOutputTokensPerCall).toBe(16384);
    expect(DEFAULT_BUDGET_CONFIG.maxTotalRetries).toBe(6);
  });
});
