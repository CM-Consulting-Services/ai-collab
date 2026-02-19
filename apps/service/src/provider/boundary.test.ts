// apps/service/src/provider/boundary.test.ts
//
// Provider boundary compliance tests.
// Verifies no vendor SDK types leak past adapter files.
// Uses Node.js fs to read file contents and check imports.
//
// Per reviewer correction A: Tests that depend on adapter files
// skip gracefully when adapters don't exist (8.2.x/8.3.x not yet implemented).

import { describe, test, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

// Portable ESM directory resolution (per reviewer correction E)
const PROVIDER_DIR = path.dirname(fileURLToPath(import.meta.url));

/**
 * Read file contents from the provider directory.
 * Returns null if file does not exist.
 */
function readProviderFile(fileName: string): string | null {
  const filePath = path.join(PROVIDER_DIR, fileName);
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return null;
  }
}

/**
 * Check if a file contains vendor SDK import statements.
 * Returns an array of matching import lines.
 */
function findVendorImports(content: string): string[] {
  const vendorPatterns = [
    /import.*from\s+['"]@anthropic-ai\/sdk['"]/,
    /import.*from\s+['"]openai['"]/,
    /import.*from\s+['"]openai\//,
    /require\s*\(\s*['"]@anthropic-ai\/sdk['"]\s*\)/,
    /require\s*\(\s*['"]openai['"]\s*\)/,
  ];

  return content
    .split('\n')
    .filter((line) =>
      vendorPatterns.some((pattern) => pattern.test(line)),
    );
}

describe('Provider Boundary Compliance (8.4.1)', () => {
  // Non-adapter files that MUST NOT have vendor SDK imports
  const NON_ADAPTER_FILES = [
    'types.ts',
    'registry.ts',
    'errors.ts',
    'index.ts',
    'retry.ts',
    'config-validation.ts',
    'budget.ts',
  ];

  // Adapter files that ARE expected to have vendor SDK imports
  const ADAPTER_FILES = ['anthropic.ts', 'openai.ts'];

  test('BOUNDARY-1: non-adapter provider files have no vendor SDK imports', () => {
    for (const fileName of NON_ADAPTER_FILES) {
      const content = readProviderFile(fileName);
      if (content === null) {
        // File does not exist yet -- skip (will be created by predecessor WBS)
        continue;
      }

      const vendorImports = findVendorImports(content);
      expect(
        vendorImports,
        `${fileName} must not contain vendor SDK imports, found: ${vendorImports.join(', ')}`,
      ).toHaveLength(0);
    }
  });

  test('BOUNDARY-2: adapter files contain vendor SDK imports (confirms adapters exist)', () => {
    // Per reviewer correction A: Skip when adapters don't exist
    const adaptersExist = ADAPTER_FILES.some(
      (file) => readProviderFile(file) !== null,
    );

    if (!adaptersExist) {
      // Adapters not yet implemented (8.2.x and 8.3.x blockers)
      console.warn(
        'BOUNDARY-2 skipped: Adapters not yet on disk. Blocked by WBS 8.2.x and 8.3.x.',
      );
      return;
    }

    for (const fileName of ADAPTER_FILES) {
      const content = readProviderFile(fileName);
      if (content === null) {
        // This adapter doesn't exist but others do; skip this specific adapter
        continue;
      }

      const vendorImports = findVendorImports(content);
      expect(
        vendorImports.length,
        `${fileName} should contain vendor SDK imports (it is an adapter)`,
      ).toBeGreaterThan(0);
    }
  });

  test('BOUNDARY-3: ProviderResult type has no vendor SDK type references', () => {
    const content = readProviderFile('types.ts');
    expect(content).not.toBeNull();

    // Check that ProviderResult does not reference vendor types
    const providerResultBlock = content!.match(
      /export interface ProviderResult[\s\S]*?\}/,
    );
    expect(providerResultBlock).not.toBeNull();

    const resultContent = providerResultBlock![0];
    expect(resultContent).not.toContain('Anthropic');
    expect(resultContent).not.toContain('OpenAI');
    expect(resultContent).not.toContain('ChatCompletion');
    expect(resultContent).not.toContain('Message');
    expect(resultContent).not.toContain('ContentBlock');
  });
});
