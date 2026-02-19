/**
 * Service port interfaces.
 * Enables dependency inversion and unit testing.
 */

/**
 * Filesystem port interface.
 * Enables dependency inversion and unit testing without VS Code host.
 *
 * F-006 Fix: Extract filesystem operations to injectable port.
 */
export interface FilesystemPort {
  /**
   * Read file content as UTF-8 string.
   * Contract: if the file is currently open in a VS Code editor,
   * returns TextDocument.getText() (includes unsaved changes).
   * Falls back to disk read when the file is not open in an editor.
   * @param absolutePath Absolute path to file
   * @returns File content as string
   * @throws Error if file cannot be read
   */
  readFileAsString(absolutePath: string): Promise<string>;

  /**
   * Get file statistics (for preview).
   * @param absolutePath Absolute path to file
   * @returns File stats with size property
   * @throws Error if file cannot be accessed
   */
  stat(absolutePath: string): Promise<{ size: number }>;

  /**
   * Discover files matching the given glob patterns.
   * Routes through VS Code workspace.findFiles() in the adapter.
   * Service code must not call vscode.workspace.findFiles() directly.
   *
   * @param include Glob pattern for files to include (e.g. "**\/*.ts")
   * @param exclude Array of glob patterns to exclude
   * @param maxFiles Maximum number of files to return
   * @returns Array of absolute file paths matching the include pattern
   * @throws Error if discovery fails
   */
  discoverFiles(include: string, exclude: string[], maxFiles: number): Promise<string[]>;
}
