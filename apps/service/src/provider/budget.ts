// apps/service/src/provider/budget.ts
//
// Budget guard for provider cost controls.
// Enforces max tokens per call and max total retries.
// Rejects over-budget requests before API dispatch.
//
// IMPORTANT: ModelConfig.maxTokens is defined as max OUTPUT tokens only
// (per WBS 8.4.6 and reviewer correction D). The budget guard enforces
// a limit on output tokens to prevent runaway generation costs.
// Input token budget enforcement (if needed) is a separate concern for
// the orchestration layer (Phase 9).

import type { ModelConfig } from './types.js';

/**
 * Budget configuration loaded at service startup.
 * All limits are configurable. Defaults match WBS specification.
 */
export interface BudgetConfig {
  /**
   * Maximum output tokens per individual API call. Default: 16384.
   *
   * This limit applies to ModelConfig.maxTokens, which specifies
   * the maximum number of OUTPUT tokens the model will generate.
   * Input tokens are NOT included in this budget.
   */
  readonly maxOutputTokensPerCall: number;
  /** Maximum total retry attempts across provider-level and step-level. Default: 6. */
  readonly maxTotalRetries: number;
}

/** Default budget configuration per WBS 8.4.6 specification. */
export const DEFAULT_BUDGET_CONFIG: BudgetConfig = {
  maxOutputTokensPerCall: 16_384,
  maxTotalRetries: 6,
};

/**
 * Error thrown when a request exceeds budget limits.
 *
 * Extends Error for stack trace and instanceof support.
 * Carries the limit, actual value, and resource name for diagnostics.
 *
 * Note: This is NOT a ProviderError. Budget violations happen
 * before the provider is called. The orchestration layer (10.4.5)
 * maps this to the BUDGET_EXCEEDED protocol error code when it exists.
 */
export class BudgetExceededError extends Error {
  readonly resource: string;
  readonly limit: number;
  readonly actual: number;

  constructor(resource: string, limit: number, actual: number) {
    super(
      `Budget exceeded: ${resource} limit is ${limit}, requested ${actual}`,
    );
    this.name = 'BudgetExceededError';
    this.resource = resource;
    this.limit = limit;
    this.actual = actual;
  }
}

/**
 * Budget guard that enforces cost controls at the provider boundary.
 *
 * Usage:
 * 1. Create a BudgetGuard with the budget config at service startup
 * 2. Call `check(config)` before each provider `generate()` call
 * 3. Call `recordAttempt()` for each retry attempt (provider + step level)
 * 4. Call `resetAttempts()` at the start of each new orchestration flow
 *
 * Thread-safety: Each orchestration flow should get its own BudgetGuard
 * instance to track per-flow retry counts.
 */
export class BudgetGuard {
  private readonly config: BudgetConfig;
  private attemptCount: number;

  constructor(config?: Partial<BudgetConfig>) {
    this.config = {
      maxOutputTokensPerCall: config?.maxOutputTokensPerCall ?? DEFAULT_BUDGET_CONFIG.maxOutputTokensPerCall,
      maxTotalRetries: config?.maxTotalRetries ?? DEFAULT_BUDGET_CONFIG.maxTotalRetries,
    };
    this.attemptCount = 0;
  }

  /**
   * Check if a model config's token request is within budget.
   *
   * Enforces maxOutputTokensPerCall limit against config.maxTokens
   * (which specifies max OUTPUT tokens only, per WBS 8.4.6).
   *
   * @param config - ModelConfig to check (uses maxTokens field)
   * @throws BudgetExceededError if maxTokens exceeds the per-call limit
   */
  check(config: ModelConfig): void {
    if (
      config.maxTokens !== undefined &&
      config.maxTokens > this.config.maxOutputTokensPerCall
    ) {
      throw new BudgetExceededError(
        'maxOutputTokensPerCall',
        this.config.maxOutputTokensPerCall,
        config.maxTokens,
      );
    }
  }

  /**
   * Record a retry attempt and check against the total retry budget.
   *
   * @throws BudgetExceededError if total attempts exceed the retry limit
   */
  recordAttempt(): void {
    this.attemptCount++;
    if (this.attemptCount > this.config.maxTotalRetries) {
      throw new BudgetExceededError(
        'maxTotalRetries',
        this.config.maxTotalRetries,
        this.attemptCount,
      );
    }
  }

  /**
   * Reset the attempt counter. Called at the start of each new
   * orchestration flow.
   */
  resetAttempts(): void {
    this.attemptCount = 0;
  }

  /**
   * Returns the current attempt count (for diagnostics/logging).
   */
  get attempts(): number {
    return this.attemptCount;
  }

  /**
   * Returns the budget configuration (for diagnostics/logging).
   */
  get budgetConfig(): BudgetConfig {
    return this.config;
  }
}
