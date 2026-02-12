import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import {
  SERVICE_URL_DEFAULT,
  TIMEOUT_DEFAULT,
  AUTO_REFRESH_DEFAULT,
  MAX_CONTEXT_FILES_DEFAULT,
} from './defaults';

describe('Schema Defaults Consistency', () => {
  it('package.json defaults match defaults.ts', () => {
    // Load package.json
    const packageJsonPath = path.resolve(__dirname, '../../package.json');
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));

    // Extract configuration properties
    const config = packageJson.contributes?.configuration?.properties;
    expect(config).toBeDefined();

    // Verify defaults match
    expect(config['ai-collab.serviceUrl']?.default).toBe(SERVICE_URL_DEFAULT);
    expect(config['ai-collab.timeout']?.default).toBe(TIMEOUT_DEFAULT);
    expect(config['ai-collab.autoRefresh']?.default).toBe(AUTO_REFRESH_DEFAULT);
    expect(config['ai-collab.maxContextFiles']?.default).toBe(MAX_CONTEXT_FILES_DEFAULT);
  });
});
