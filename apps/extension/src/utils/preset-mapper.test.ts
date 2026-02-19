import { describe, it, expect } from 'vitest';
import { getPresetConfig } from './preset-mapper.js';

describe('getPresetConfig', () => {
  it('should return conservative preset config (ORC-PRESET-MAP-1)', () => {
    const config = getPresetConfig('conservative');

    expect(config.name).toBe('conservative');
    expect(config.displayName).toBe('Conservative');
    expect(config.modelRef).toEqual({
      vendor: 'anthropic',
      name: 'claude-3-5-sonnet'
    });
    expect(config.configOverrides).toEqual({
      temperature: 0.3,
      maxTokens: 4000
    });
  });

  it('should return balanced preset config', () => {
    const config = getPresetConfig('balanced');

    expect(config.name).toBe('balanced');
    expect(config.displayName).toBe('Balanced');
    expect(config.modelRef).toEqual({
      vendor: 'anthropic',
      name: 'claude-3-5-sonnet'
    });
    expect(config.configOverrides).toEqual({
      temperature: 0.7,
      maxTokens: 4000
    });
  });

  it('should return creative preset config', () => {
    const config = getPresetConfig('creative');

    expect(config.name).toBe('creative');
    expect(config.displayName).toBe('Creative');
    expect(config.modelRef).toEqual({
      vendor: 'anthropic',
      name: 'claude-3-5-sonnet'
    });
    expect(config.configOverrides).toEqual({
      temperature: 0.9,
      maxTokens: 4000
    });
  });

  it('should return ModelRef type from protocol', () => {
    const config = getPresetConfig('balanced');

    // Verify structure matches protocol ModelRef
    expect(config.modelRef).toHaveProperty('vendor');
    expect(config.modelRef).toHaveProperty('name');
    expect(typeof config.modelRef.vendor).toBe('string');
    expect(typeof config.modelRef.name).toBe('string');
  });

  it('should return ModelConfigOverrides type from protocol', () => {
    const config = getPresetConfig('balanced');

    // Verify structure matches protocol ModelConfigOverrides
    expect(config.configOverrides).toHaveProperty('temperature');
    expect(config.configOverrides).toHaveProperty('maxTokens');
    expect(typeof config.configOverrides.temperature).toBe('number');
    expect(typeof config.configOverrides.maxTokens).toBe('number');
  });
});
