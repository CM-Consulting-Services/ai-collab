/**
 * Utility functions for extension.
 */
export { getFileStats } from './file-stats.js';
export { redactForLogging } from './redaction.js';
export { getPresetConfig, type PresetConfig } from './preset-mapper.js';
export { PatchApplicator, validateWorkspacePath } from './patch-applicator.js';
export type { ApplyResult, PatchApplyErrorCode } from './patch-applicator.js';
export { ConflictDetector } from './conflict-detector.js';
export type { ConflictInfo, ConflictSeverity } from './conflict-detector.js';
export { BackupManager } from './backup-manager.js';
export { calculateLineOffset, adjustHunkStartLine, validateHunkRange } from './hunk-calculator.js';
export {
  createVirtualDocument,
  extractOldContent,
  extractNewContent,
  generateHunkDiffString,
  generateHunkDiff
} from './diff-generator.js';
export { withTimeout, TimeoutError } from './timeout-controller.js';
