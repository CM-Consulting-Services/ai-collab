import * as vscode from 'vscode';
import { ConfigReader, ConfigChangeSource, Disposable } from './ports';
import { SettingKeys } from './types';

/**
 * VS Code configuration adapter.
 * Implements port interfaces using VS Code workspace configuration API.
 */
export class VSCodeConfigSource implements ConfigReader, ConfigChangeSource {
  getString(key: string, defaultValue: string): string {
    return vscode.workspace.getConfiguration().get<string>(key, defaultValue);
  }

  getNumber(key: string, defaultValue: number): number {
    return vscode.workspace.getConfiguration().get<number>(key, defaultValue);
  }

  getBoolean(key: string, defaultValue: boolean): boolean {
    return vscode.workspace.getConfiguration().get<boolean>(key, defaultValue);
  }

  /**
   * F-001 Fix: Implement getObject method.
   * Returns deep copy to prevent config state mutation.
   */
  getObject<T>(key: string, defaultValue: T): T {
    const config = vscode.workspace.getConfiguration();
    const value = config.get<T>(key);

    if (value === undefined) {
      // Return deep copy of default
      return JSON.parse(JSON.stringify(defaultValue));
    }

    // Return deep copy of config value
    return JSON.parse(JSON.stringify(value));
  }

  onDidChange(listener: (keys: string[]) => void): Disposable {
    return vscode.workspace.onDidChangeConfiguration((e) => {
      const relevantKeys = Object.values(SettingKeys).filter((key) =>
        e.affectsConfiguration(key)
      );
      if (relevantKeys.length > 0) {
        listener(relevantKeys);
      }
    });
  }
}
