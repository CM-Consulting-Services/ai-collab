// apps/service/src/provider/config-validation.ts
//
// ModelConfig validation at the provider boundary.
// Validates ranges before config reaches adapter code.
// Pure function: deterministic, no side effects.
//
// NOTE: Config validation throws ProviderError with category
// INVALID_RESPONSE for invalid input config. This is a semantic
// compromise (INVALID_RESPONSE typically means the provider API
// returned invalid data, not that the input config was invalid).
// However, this maps to VALIDATION_ERROR via mapProviderErrorToServiceError,
// which is semantically correct at the service layer.
// Follow-up: FU-8.4-4 to introduce a dedicated INPUT_VALIDATION category.

import type { ModelConfig } from './types.js';
import { ProviderError } from './types.js';

/** Maximum allowed number of stop sequences. */
const MAX_STOP_SEQUENCES = 16;

/** Minimum allowed temperature. */
const MIN_TEMPERATURE = 0;

/** Maximum allowed temperature. */
const MAX_TEMPERATURE = 2;

/**
 * Validate a ModelConfig at the provider boundary.
 *
 * Rules:
 * - temperature: must be in [0, 2] when provided
 * - maxTokens: must be > 0 when provided (maxTokens = max OUTPUT tokens only)
 * - stopSequences: length must be <= 16 when provided
 *
 * Each field is optional. If not provided, it passes validation
 * (adapters use their own defaults).
 *
 * @param config - ModelConfig to validate
 * @returns The validated config (unchanged if valid)
 * @throws ProviderError with INVALID_RESPONSE category on validation failure
 */
export function validateModelConfig(config: ModelConfig): ModelConfig {
  if (config.temperature !== undefined) {
    if (
      typeof config.temperature !== 'number' ||
      !Number.isFinite(config.temperature)
    ) {
      throw new ProviderError(
        'ModelConfig.temperature must be a finite number',
        'INVALID_RESPONSE',
      );
    }
    if (config.temperature < MIN_TEMPERATURE) {
      throw new ProviderError(
        `ModelConfig.temperature must be >= ${MIN_TEMPERATURE}, got ${config.temperature}`,
        'INVALID_RESPONSE',
      );
    }
    if (config.temperature > MAX_TEMPERATURE) {
      throw new ProviderError(
        `ModelConfig.temperature must be <= ${MAX_TEMPERATURE}, got ${config.temperature}`,
        'INVALID_RESPONSE',
      );
    }
  }

  if (config.maxTokens !== undefined) {
    if (
      typeof config.maxTokens !== 'number' ||
      !Number.isFinite(config.maxTokens) ||
      !Number.isInteger(config.maxTokens)
    ) {
      throw new ProviderError(
        'ModelConfig.maxTokens must be a finite integer',
        'INVALID_RESPONSE',
      );
    }
    if (config.maxTokens <= 0) {
      throw new ProviderError(
        `ModelConfig.maxTokens must be > 0, got ${config.maxTokens}`,
        'INVALID_RESPONSE',
      );
    }
  }

  if (config.stopSequences !== undefined) {
    if (config.stopSequences.length > MAX_STOP_SEQUENCES) {
      throw new ProviderError(
        `ModelConfig.stopSequences length must be <= ${MAX_STOP_SEQUENCES}, got ${config.stopSequences.length}`,
        'INVALID_RESPONSE',
      );
    }
  }

  return config;
}
