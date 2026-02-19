import { ConfigReader, ConfigChangeSource, Disposable } from './ports';
import { ExtensionConfig, SettingKeys } from './types';
import { ContextCaptureSettings, validateContextSettings } from './context-settings.js';
import {
  SERVICE_URL_DEFAULT,
  TIMEOUT_DEFAULT,
  AUTO_REFRESH_DEFAULT,
  MAX_CONTEXT_FILES_DEFAULT,
  ORCHESTRATION_TIMEOUT_DEFAULT,
  MAX_CONTEXT_BYTES_DEFAULT,
  MAX_BYTES_PER_FILE_DEFAULT,
  DEFAULT_PROVIDERS,
  DEFAULT_MODEL_CONFIG,
} from './defaults';
import type {
  ProviderAssignmentsType,
  ModelConfigOverridesType,
} from '@ai-collab/protocol';

/**
 * Event listener for configuration changes.
 */
export type ConfigChangeListener = (config: ExtensionConfig) => void;

/**
 * Configuration manager for AI Code Collaboration extension.
 * Provides typed access to VS Code settings and emits change events.
 *
 * DIP: Depends only on port interfaces (ConfigReader, ConfigChangeSource),
 * not on VS Code APIs directly.
 */
export class ConfigManager {
  private listeners: ConfigChangeListener[] = [];
  private changeSubscription: Disposable | undefined;
  private contextSettingsDisposables: Disposable[] = [];

  constructor(
    private readonly reader: ConfigReader,
    private readonly changeSource: ConfigChangeSource
  ) {
    // Subscribe to configuration changes
    this.changeSubscription = this.changeSource.onDidChange(() => {
      const config = this.getAll();
      this.listeners.forEach((listener) => listener(config));
    });
  }

  /**
   * Returns the service URL setting.
   * @returns Service URL (default: "http://localhost:3333")
   */
  public getServiceUrl(): string {
    return this.reader.getString(SettingKeys.SERVICE_URL, SERVICE_URL_DEFAULT);
  }

  /**
   * Returns the request timeout setting.
   * @returns Timeout in milliseconds (default: 30000)
   */
  public getTimeout(): number {
    return this.reader.getNumber(SettingKeys.TIMEOUT, TIMEOUT_DEFAULT);
  }

  /**
   * Returns the auto-refresh setting.
   * @returns True if auto-refresh is enabled (default: true)
   */
  public getAutoRefresh(): boolean {
    return this.reader.getBoolean(SettingKeys.AUTO_REFRESH, AUTO_REFRESH_DEFAULT);
  }

  /**
   * Returns the max context files setting.
   * @returns Maximum number of context files (default: 20)
   */
  public getMaxContextFiles(): number {
    return this.reader.getNumber(SettingKeys.MAX_CONTEXT_FILES, MAX_CONTEXT_FILES_DEFAULT);
  }

  /**
   * Get orchestration timeout in milliseconds.
   * Validated at boundary: 1s to 10min.
   * F-004 Fix: Add typed getter with validation.
   */
  public getOrchestrationTimeout(): number {
    const value = this.reader.getNumber('ai-collab.orchestrationTimeout', ORCHESTRATION_TIMEOUT_DEFAULT);
    if (value < 1000 || value > 600000) {
      throw new Error(
        `Invalid orchestrationTimeout: ${value}ms. Must be 1000-600000ms (1s-10min).`
      );
    }
    return value;
  }

  /**
   * Get max context bytes.
   * Validated at boundary: 1KB to 10MB.
   * F-004 Fix: Add typed getter with validation.
   */
  public getMaxContextBytes(): number {
    const value = this.reader.getNumber('ai-collab.maxContextBytes', MAX_CONTEXT_BYTES_DEFAULT);
    if (value < 1024 || value > 10485760) {
      throw new Error(
        `Invalid maxContextBytes: ${value} bytes. Must be 1024-10485760 (1KB-10MB).`
      );
    }
    return value;
  }

  /**
   * Get max bytes per file.
   * Validated at boundary: 1KB to 5MB.
   * F-004 Fix: Add typed getter with validation.
   */
  public getMaxBytesPerFile(): number {
    const value = this.reader.getNumber(SettingKeys.MAX_BYTES_PER_FILE, MAX_BYTES_PER_FILE_DEFAULT);
    if (value < 1024 || value > 5242880) {
      throw new Error(
        `Invalid maxBytesPerFile: ${value} bytes. Must be 1024-5242880 (1KB-5MB).`
      );
    }
    return value;
  }

  /**
   * Get default provider assignments.
   * Returns typed ProviderAssignments (ModelRef per role).
   * F-004 Fix: Add typed getter with validation.
   * F-010 Note: VS Code JSON schema doesn't enforce strict object validation,
   * so we validate structure here.
   */
  public getDefaultProviders(): ProviderAssignmentsType {
    const config = this.reader.getObject<ProviderAssignmentsType>(
      'ai-collab.defaultProviders',
      DEFAULT_PROVIDERS
    );

    // Validate structure
    this.validateProviderAssignments(config);
    return config;
  }

  /**
   * Get default model config overrides.
   * Returns typed ModelConfigOverrides.
   * F-004 Fix: Add typed getter with validation.
   */
  public getDefaultModelConfig(): ModelConfigOverridesType {
    const config = this.reader.getObject<ModelConfigOverridesType>(
      'ai-collab.modelConfig',
      DEFAULT_MODEL_CONFIG
    );

    // Validate ranges
    if (config.temperature !== undefined) {
      if (config.temperature < 0 || config.temperature > 2) {
        throw new Error(
          `Invalid temperature: ${config.temperature}. Must be 0-2.`
        );
      }
    }

    if (config.maxTokens !== undefined) {
      if (config.maxTokens < 1 || config.maxTokens > 100000) {
        throw new Error(
          `Invalid maxTokens: ${config.maxTokens}. Must be 1-100000.`
        );
      }
    }

    return config;
  }

  /**
   * Validate provider assignments structure.
   * F-010: Explicit validation since VS Code schema doesn't reject unknown keys.
   */
  private validateProviderAssignments(config: ProviderAssignmentsType): void {
    const roles = ['plan', 'critique', 'decision', 'patch'] as const;
    for (const role of roles) {
      const ref = config[role];
      if (ref) {
        if (!ref.vendor || typeof ref.vendor !== 'string') {
          throw new Error(`Invalid ModelRef for ${role}: missing or invalid vendor`);
        }
        if (!ref.name || typeof ref.name !== 'string') {
          throw new Error(`Invalid ModelRef for ${role}: missing or invalid name`);
        }
      }
    }
  }

  /**
   * Returns all configuration values as a typed object.
   * @returns ExtensionConfig object with all settings
   */
  public getAll(): ExtensionConfig {
    return {
      serviceUrl: this.getServiceUrl(),
      timeout: this.getTimeout(),
      autoRefresh: this.getAutoRefresh(),
      maxContextFiles: this.getMaxContextFiles(),
    };
  }

  /**
   * Subscribe to configuration changes.
   * @param listener Callback invoked when configuration changes
   * @returns Disposable to unsubscribe
   */
  public onDidChangeConfiguration(listener: ConfigChangeListener): Disposable {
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

  /**
   * Get context capture settings with validation and defaults.
   *
   * Reads all context-specific keys via the injected ConfigReader port.
   * Sources maxFiles from getMaxContextFiles() and maxFileSizeBytes from getMaxBytesPerFile()
   * to avoid duplicating settings already defined in package.json from WBS 11.3.x.
   */
  public getContextSettings(): ContextCaptureSettings {
    // Note: getMaxBytesPerFile() throws if stored value is outside [1024, 5242880].
    // getContextSettings() intentionally propagates this exception — callers must
    // handle it. In practice, VS Code's schema enforcement makes out-of-range
    // values impossible via the settings UI.
    return validateContextSettings({
      maxFiles: this.getMaxContextFiles(),
      maxFileSizeBytes: this.getMaxBytesPerFile(),
      includeExtensions: this.reader.getObject<string[]>(
        SettingKeys.CONTEXT_INCLUDE_EXTENSIONS,
        ['.ts', '.tsx', '.js', '.jsx', '.json', '.md', '.py', '.rs', '.go']
      ),
      excludePatterns: this.reader.getObject<string[]>(
        SettingKeys.CONTEXT_EXCLUDE_PATTERNS,
        ['**/node_modules/**', '**/dist/**', '**/.git/**']
      ),
      captureTimeoutMs: this.reader.getNumber(SettingKeys.CONTEXT_CAPTURE_TIMEOUT_MS, 5000),
    });
  }

  /**
   * Subscribe to context settings changes.
   *
   * Uses the injected ConfigChangeSource port (this.changeSource.onDidChange).
   * Fires the listener only when a context-relevant key has changed.
   * VSCodeConfigSource.onDidChange filters by Object.values(SettingKeys), so
   * new keys must be present in SettingKeys for this to fire.
   *
   * Subscriptions are tracked in contextSettingsDisposables and cleaned up by dispose().
   *
   * @param listener Callback invoked when context settings change
   * @returns Disposable to unsubscribe
   */
  public onContextSettingsChanged(
    listener: (settings: ContextCaptureSettings) => void
  ): Disposable {
    const contextKeys: string[] = [
      SettingKeys.CONTEXT_INCLUDE_EXTENSIONS,
      SettingKeys.CONTEXT_EXCLUDE_PATTERNS,
      SettingKeys.CONTEXT_CAPTURE_TIMEOUT_MS,
      SettingKeys.MAX_CONTEXT_FILES,
      SettingKeys.MAX_BYTES_PER_FILE,
    ];
    const subscription = this.changeSource.onDidChange((keys) => {
      if (keys.some(k => contextKeys.includes(k))) {
        listener(this.getContextSettings());
      }
    });
    this.contextSettingsDisposables.push(subscription);
    return subscription;
  }

  /**
   * Dispose of event listeners, including context settings subscriptions.
   */
  public dispose(): void {
    this.listeners = [];
    if (this.changeSubscription) {
      this.changeSubscription.dispose();
      this.changeSubscription = undefined;
    }
    this.contextSettingsDisposables.forEach(d => d.dispose());
    this.contextSettingsDisposables = [];
  }
}
