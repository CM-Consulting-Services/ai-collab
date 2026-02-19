import type { ModelRef, ModelConfigOverrides } from '@ai-collab/protocol';
import type { PresetName } from '../types/webview-message.js';

/**
 * Preset configuration.
 * Maps UI preset to protocol types (ModelRef + ModelConfigOverrides).
 */
export interface PresetConfig {
  name: PresetName;
  displayName: string;
  description: string;
  modelRef: ModelRef;
  configOverrides: ModelConfigOverrides;
}

/**
 * Get preset configuration for a preset name.
 * Returns protocol-compliant types only (no invented types).
 *
 * Config Precedence Rule:
 * - If preset provided: Use preset modelRef and configOverrides
 * - If preset NOT provided: Use ConfigManager.getDefaultProviders() and getDefaultModelConfig()
 * - Preset ALWAYS overrides defaults when explicitly selected
 *
 * Test: ORC-CONFIG-PRECEDENCE-1
 */
export function getPresetConfig(preset: PresetName): PresetConfig {
  const baseModel: ModelRef = {
    vendor: 'anthropic',
    name: 'claude-3-5-sonnet'
  };

  switch (preset) {
    case 'conservative':
      return {
        name: 'conservative',
        displayName: 'Conservative',
        description: 'Lower temperature for more deterministic outputs',
        modelRef: baseModel,
        configOverrides: { temperature: 0.3, maxTokens: 4000 }
      };

    case 'balanced':
      return {
        name: 'balanced',
        displayName: 'Balanced',
        description: 'Moderate temperature for balanced creativity',
        modelRef: baseModel,
        configOverrides: { temperature: 0.7, maxTokens: 4000 }
      };

    case 'creative':
      return {
        name: 'creative',
        displayName: 'Creative',
        description: 'Higher temperature for more varied outputs',
        modelRef: baseModel,
        configOverrides: { temperature: 0.9, maxTokens: 4000 }
      };
  }
}
