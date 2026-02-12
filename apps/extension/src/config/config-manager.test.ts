import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ConfigManager, ConfigChangeListener } from './config-manager';
import { ConfigReader, ConfigChangeSource, Disposable } from './ports';
import { ExtensionConfig, SettingKeys } from './types';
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
});
