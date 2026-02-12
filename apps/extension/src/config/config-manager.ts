import { ConfigReader, ConfigChangeSource, Disposable } from './ports';
import { ExtensionConfig, SettingKeys } from './types';
import {
  SERVICE_URL_DEFAULT,
  TIMEOUT_DEFAULT,
  AUTO_REFRESH_DEFAULT,
  MAX_CONTEXT_FILES_DEFAULT,
} from './defaults';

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
   * Dispose of event listeners.
   */
  public dispose(): void {
    this.listeners = [];
    if (this.changeSubscription) {
      this.changeSubscription.dispose();
      this.changeSubscription = undefined;
    }
  }
}
