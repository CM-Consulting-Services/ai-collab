import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ConfigManager, ConfigChangeListener } from './config-manager';
import { ConfigReader, ConfigChangeSource, Disposable } from './ports';
import { ExtensionConfig, SettingKeys } from './types';
import type { ContextCaptureSettings } from './context-settings'; // M-2 fix: required for type annotation
import {
  SERVICE_URL_DEFAULT,
  TIMEOUT_DEFAULT,
  AUTO_REFRESH_DEFAULT,
  MAX_CONTEXT_FILES_DEFAULT,
} from './defaults';

/**
 * Fake ConfigReader for testing.
 */
class FakeConfigReader implements ConfigReader {
  private values: Map<string, any> = new Map();

  set(key: string, value: any): void {
    this.values.set(key, value);
  }

  getString(key: string, defaultValue: string): string {
    return this.values.get(key) ?? defaultValue;
  }

  getNumber(key: string, defaultValue: number): number {
    return this.values.get(key) ?? defaultValue;
  }

  getBoolean(key: string, defaultValue: boolean): boolean {
    return this.values.get(key) ?? defaultValue;
  }

  getObject<T>(key: string, defaultValue: T): T {
    const value = this.values.get(key);
    if (value === undefined) {
      return JSON.parse(JSON.stringify(defaultValue));
    }
    return JSON.parse(JSON.stringify(value));
  }
}

/**
 * Fake ConfigChangeSource for testing.
 */
class FakeConfigChangeSource implements ConfigChangeSource {
  private listeners: Array<(keys: string[]) => void> = [];

  onDidChange(listener: (keys: string[]) => void): Disposable {
    this.listeners.push(listener);
    return {
      dispose: () => {
        const index = this.listeners.indexOf(listener);
        if (index >= 0) {
          this.listeners.splice(index, 1);
        }
      },
    };
  }

  /** Trigger change notification for testing */
  triggerChange(keys: string[]): void {
    this.listeners.forEach((listener) => listener(keys));
  }
}

describe('ConfigManager', () => {
  let reader: FakeConfigReader;
  let changeSource: FakeConfigChangeSource;
  let configManager: ConfigManager;

  beforeEach(() => {
    reader = new FakeConfigReader();
    changeSource = new FakeConfigChangeSource();
    configManager = new ConfigManager(reader, changeSource);
  });

  afterEach(() => {
    configManager.dispose();
  });

  it('getServiceUrl returns default when not configured', () => {
    const url = configManager.getServiceUrl();
    expect(url).toBe(SERVICE_URL_DEFAULT);
  });

  it('getTimeout returns default when not configured', () => {
    const timeout = configManager.getTimeout();
    expect(timeout).toBe(TIMEOUT_DEFAULT);
  });

  it('getAutoRefresh returns default when not configured', () => {
    const autoRefresh = configManager.getAutoRefresh();
    expect(autoRefresh).toBe(AUTO_REFRESH_DEFAULT);
  });

  it('getMaxContextFiles returns default when not configured', () => {
    const maxFiles = configManager.getMaxContextFiles();
    expect(maxFiles).toBe(MAX_CONTEXT_FILES_DEFAULT);
  });

  it('getServiceUrl returns configured value', () => {
    reader.set(SettingKeys.SERVICE_URL, 'http://test:3000');
    const url = configManager.getServiceUrl();
    expect(url).toBe('http://test:3000');
  });

  it('getTimeout returns configured value', () => {
    reader.set(SettingKeys.TIMEOUT, 15000);
    const timeout = configManager.getTimeout();
    expect(timeout).toBe(15000);
  });

  it('getAutoRefresh returns configured value', () => {
    reader.set(SettingKeys.AUTO_REFRESH, false);
    const autoRefresh = configManager.getAutoRefresh();
    expect(autoRefresh).toBe(false);
  });

  it('getMaxContextFiles returns configured value', () => {
    reader.set(SettingKeys.MAX_CONTEXT_FILES, 10);
    const maxFiles = configManager.getMaxContextFiles();
    expect(maxFiles).toBe(10);
  });

  it('getAll returns all configuration values', () => {
    reader.set(SettingKeys.SERVICE_URL, 'http://test:3000');
    reader.set(SettingKeys.TIMEOUT, 15000);
    reader.set(SettingKeys.AUTO_REFRESH, false);
    reader.set(SettingKeys.MAX_CONTEXT_FILES, 10);

    const config = configManager.getAll();
    expect(config.serviceUrl).toBe('http://test:3000');
    expect(config.timeout).toBe(15000);
    expect(config.autoRefresh).toBe(false);
    expect(config.maxContextFiles).toBe(10);
  });

  it('onDidChangeConfiguration fires when settings change', () => {
    let fired = false;
    let receivedConfig: ExtensionConfig | undefined;

    configManager.onDidChangeConfiguration((config) => {
      fired = true;
      receivedConfig = config;
    });

    // Update a value
    reader.set(SettingKeys.SERVICE_URL, 'http://changed:3000');

    // Trigger change notification
    changeSource.triggerChange([SettingKeys.SERVICE_URL]);

    expect(fired).toBe(true);
    expect(receivedConfig?.serviceUrl).toBe('http://changed:3000');
  });

  it('unsubscribe stops receiving events', () => {
    let fireCount = 0;

    const subscription = configManager.onDidChangeConfiguration(() => {
      fireCount++;
    });

    // Trigger change
    changeSource.triggerChange([SettingKeys.SERVICE_URL]);
    expect(fireCount).toBe(1);

    // Unsubscribe
    subscription.dispose();

    // Trigger change again
    changeSource.triggerChange([SettingKeys.SERVICE_URL]);
    expect(fireCount).toBe(1);
  });

  describe('Orchestration Settings (WBS 11.3.3)', () => {
    describe('getOrchestrationTimeout', () => {
      it('returns valid timeout within range', () => {
        reader.set('ai-collab.orchestrationTimeout', 30000);
        const timeout = configManager.getOrchestrationTimeout();
        expect(timeout).toBe(30000);
      });

      it('throws on timeout below minimum (F-004)', () => {
        reader.set('ai-collab.orchestrationTimeout', 500);
        expect(() => configManager.getOrchestrationTimeout())
          .toThrow('Invalid orchestrationTimeout: 500ms');
      });

      it('throws on timeout above maximum (F-004)', () => {
        reader.set('ai-collab.orchestrationTimeout', 700000);
        expect(() => configManager.getOrchestrationTimeout())
          .toThrow('Invalid orchestrationTimeout: 700000ms');
      });
    });

    describe('getMaxContextBytes', () => {
      it('returns valid byte count within range', () => {
        reader.set('ai-collab.maxContextBytes', 2097152);
        const bytes = configManager.getMaxContextBytes();
        expect(bytes).toBe(2097152);
      });

      it('throws on bytes below minimum (F-004)', () => {
        reader.set('ai-collab.maxContextBytes', 512);
        expect(() => configManager.getMaxContextBytes())
          .toThrow('Invalid maxContextBytes: 512 bytes');
      });

      it('throws on bytes above maximum (F-004)', () => {
        reader.set('ai-collab.maxContextBytes', 11000000);
        expect(() => configManager.getMaxContextBytes())
          .toThrow('Invalid maxContextBytes: 11000000 bytes');
      });
    });

    describe('getMaxBytesPerFile', () => {
      it('returns valid byte count within range', () => {
        reader.set('ai-collab.maxBytesPerFile', 1048576);
        const bytes = configManager.getMaxBytesPerFile();
        expect(bytes).toBe(1048576);
      });

      it('throws on bytes below minimum (F-004)', () => {
        reader.set('ai-collab.maxBytesPerFile', 512);
        expect(() => configManager.getMaxBytesPerFile())
          .toThrow('Invalid maxBytesPerFile: 512 bytes');
      });
    });

    describe('getDefaultProviders', () => {
      it('returns valid provider assignments', () => {
        const validProviders = {
          plan: { vendor: 'anthropic', name: 'claude-3-5-sonnet' },
          critique: { vendor: 'openai', name: 'gpt-4-turbo' },
          decision: { vendor: 'anthropic', name: 'claude-3-5-sonnet' },
          patch: { vendor: 'anthropic', name: 'claude-3-5-sonnet' }
        };
        reader.set('ai-collab.defaultProviders', validProviders);

        const providers = configManager.getDefaultProviders();

        expect(providers.plan?.vendor).toBe('anthropic');
        expect(providers.critique?.vendor).toBe('openai');
      });

      it('throws on missing vendor (F-010)', () => {
        const invalidProviders = {
          plan: { name: 'claude-3-5-sonnet' } as any
        };
        reader.set('ai-collab.defaultProviders', invalidProviders);

        expect(() => configManager.getDefaultProviders())
          .toThrow('missing or invalid vendor');
      });

      it('throws on missing name (F-010)', () => {
        const invalidProviders = {
          plan: { vendor: 'anthropic' } as any
        };
        reader.set('ai-collab.defaultProviders', invalidProviders);

        expect(() => configManager.getDefaultProviders())
          .toThrow('missing or invalid name');
      });
    });

    describe('getDefaultModelConfig', () => {
      it('returns valid model config', () => {
        const validConfig = {
          temperature: 0.8,
          maxTokens: 5000
        };
        reader.set('ai-collab.modelConfig', validConfig);

        const config = configManager.getDefaultModelConfig();

        expect(config.temperature).toBe(0.8);
        expect(config.maxTokens).toBe(5000);
      });

      it('throws on invalid temperature (F-004)', () => {
        const invalidConfig = {
          temperature: 3.0
        };
        reader.set('ai-collab.modelConfig', invalidConfig);

        expect(() => configManager.getDefaultModelConfig())
          .toThrow('Invalid temperature: 3');
      });

      it('throws on negative temperature (F-004)', () => {
        const invalidConfig = {
          temperature: -0.5
        };
        reader.set('ai-collab.modelConfig', invalidConfig);

        expect(() => configManager.getDefaultModelConfig())
          .toThrow('Invalid temperature: -0.5');
      });

      it('throws on invalid maxTokens (F-004)', () => {
        const invalidConfig = {
          maxTokens: 0
        };
        reader.set('ai-collab.modelConfig', invalidConfig);

        expect(() => configManager.getDefaultModelConfig())
          .toThrow('Invalid maxTokens: 0');
      });
    });

    describe('F-001: getObject implementation', () => {
      it('returns deep copy to prevent mutation', () => {
        const original = { nested: { value: 42 } };
        reader.set('test.key', original);

        const result = reader.getObject('test.key', {});
        result.nested.value = 99;

        const result2 = reader.getObject('test.key', {});
        expect(result2.nested.value).toBe(42);
      });
    });
  });

  describe('Context Settings (WBS 15.3.x)', () => {
    describe('getContextSettings', () => {
      it('returns defaults when no values saved', () => {
        const reader = new FakeConfigReader();
        const manager = new ConfigManager(reader, new FakeConfigChangeSource());
        const settings = manager.getContextSettings();
        expect(settings.includeExtensions).toContain('.ts');
        expect(settings.captureTimeoutMs).toBe(5000);
        manager.dispose();
      });

      it('uses saved include extensions', () => {
        const reader = new FakeConfigReader();
        reader.set(SettingKeys.CONTEXT_INCLUDE_EXTENSIONS, ['.ts', '.json']);
        const manager = new ConfigManager(reader, new FakeConfigChangeSource());
        const settings = manager.getContextSettings();
        expect(settings.includeExtensions).toEqual(['.ts', '.json']);
        manager.dispose();
      });

      it('filters out invalid extensions missing leading dot', () => {
        const reader = new FakeConfigReader();
        reader.set(SettingKeys.CONTEXT_INCLUDE_EXTENSIONS, ['.ts', 'js', '.json']);
        const manager = new ConfigManager(reader, new FakeConfigChangeSource());
        const settings = manager.getContextSettings();
        expect(settings.includeExtensions).not.toContain('js');
        expect(settings.includeExtensions).toContain('.ts');
        expect(settings.includeExtensions).toContain('.json');
        manager.dispose();
      });

      it('falls back to defaults when all extensions are invalid', () => {
        const reader = new FakeConfigReader();
        reader.set(SettingKeys.CONTEXT_INCLUDE_EXTENSIONS, ['ts', 'js']);
        const manager = new ConfigManager(reader, new FakeConfigChangeSource());
        const settings = manager.getContextSettings();
        expect(settings.includeExtensions).toContain('.ts');
        manager.dispose();
      });

      it('uses saved captureTimeoutMs', () => {
        const reader = new FakeConfigReader();
        reader.set(SettingKeys.CONTEXT_CAPTURE_TIMEOUT_MS, 10000);
        const manager = new ConfigManager(reader, new FakeConfigChangeSource());
        const settings = manager.getContextSettings();
        expect(settings.captureTimeoutMs).toBe(10000);
        manager.dispose();
      });
    });

    describe('onContextSettingsChanged', () => {
      it('fires when CONTEXT_CAPTURE_TIMEOUT_MS key changes', () => {
        const source = new FakeConfigChangeSource();
        const manager = new ConfigManager(new FakeConfigReader(), source);
        const listener = vi.fn();
        manager.onContextSettingsChanged(listener);
        source.triggerChange([SettingKeys.CONTEXT_CAPTURE_TIMEOUT_MS]);
        expect(listener).toHaveBeenCalledOnce();
        manager.dispose();
      });

      it('fires when CONTEXT_INCLUDE_EXTENSIONS key changes', () => {
        const source = new FakeConfigChangeSource();
        const manager = new ConfigManager(new FakeConfigReader(), source);
        const listener = vi.fn();
        manager.onContextSettingsChanged(listener);
        source.triggerChange([SettingKeys.CONTEXT_INCLUDE_EXTENSIONS]);
        expect(listener).toHaveBeenCalledOnce();
        manager.dispose();
      });

      it('does not fire for unrelated key changes', () => {
        const source = new FakeConfigChangeSource();
        const manager = new ConfigManager(new FakeConfigReader(), source);
        const listener = vi.fn();
        manager.onContextSettingsChanged(listener);
        source.triggerChange([SettingKeys.SERVICE_URL]);
        expect(listener).not.toHaveBeenCalled();
        manager.dispose();
      });

      it('passes current settings to listener', () => {
        const reader = new FakeConfigReader();
        const source = new FakeConfigChangeSource();
        const manager = new ConfigManager(reader, source);
        let received: ContextCaptureSettings | undefined;
        manager.onContextSettingsChanged(s => { received = s; });
        reader.set(SettingKeys.CONTEXT_CAPTURE_TIMEOUT_MS, 8000);
        source.triggerChange([SettingKeys.CONTEXT_CAPTURE_TIMEOUT_MS]);
        expect(received?.captureTimeoutMs).toBe(8000);
        manager.dispose();
      });
    });
  });
});
