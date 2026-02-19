/**
 * Port interfaces for configuration management (VS Code agnostic).
 * Enables dependency inversion and unit testing.
 */

/**
 * Configuration reader interface.
 * Provides typed access to configuration values.
 */
export interface ConfigReader {
  getString(key: string, defaultValue: string): string;
  getNumber(key: string, defaultValue: number): number;
  getBoolean(key: string, defaultValue: boolean): boolean;

  /**
   * Get object configuration value.
   * Returns deep copy to prevent mutation of config state.
   * @param key Configuration key
   * @param defaultValue Default value if key not found
   * @returns Configuration object value
   */
  getObject<T>(key: string, defaultValue: T): T;
}

/**
 * Configuration change notification interface.
 * Provides change events when configuration is updated.
 */
export interface ConfigChangeSource {
  /**
   * Subscribe to configuration changes.
   * @param listener Callback invoked when relevant configuration changes
   * @returns Disposable to unsubscribe
   */
  onDidChange(listener: (keys: string[]) => void): Disposable;
}

/**
 * Disposable resource interface.
 */
export interface Disposable {
  dispose(): void;
}
