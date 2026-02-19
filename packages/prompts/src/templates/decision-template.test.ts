import { describe, test, expect } from 'vitest';
import { decisionTemplate } from './decision-template.js';
import type { PromptContext } from '../types.js';

const mockContext: PromptContext = {
  session: { sessionId: 'session-001', state: 'open' },
  artifacts: [
    {
      artifactId: 'plan-001',
      artifactType: 'plan',
      version: 1,
      content: { problemSummary: 'Fix timeout', hypotheses: [{ id: 'h1', statement: 'test' }] },
    },
    {
      artifactId: 'critique-001',
      artifactType: 'critique',
      version: 1,
      content: { summary: 'Issues found', findings: [{ id: 'f1', category: 'risk', statement: 'Concurrency risk' }] },
    },
  ],
  workspace: {
    files: [
      { path: 'src/main.ts', content: 'console.log("hello")', redacted: false },
    ],
    problemDescription: 'Synthesize a decision from plan and critique',
  },
};

const emptyContext: PromptContext = {
  session: { sessionId: 'session-002', state: 'open' },
  artifacts: [],
  workspace: {
    files: [],
    problemDescription: 'No artifacts to consider',
  },
};

describe('decisionTemplate', () => {
  test('conforms to PromptTemplate interface', () => {
    expect(decisionTemplate.id).toBe('decision-v1');
    expect(decisionTemplate.version).toBe('1.0.0');
    expect(decisionTemplate.artifactType).toBe('decision');
    expect(typeof decisionTemplate.system).toBe('string');
    expect(typeof decisionTemplate.user).toBe('function');
    expect(decisionTemplate.outputSchema).toBeDefined();
    expect(decisionTemplate.outputSchema.name).toBe('DecisionArtifact');
  });

  test('outputSchema contains only content fields (no server-set fields)', () => {
    const serverFields = ['artifactId', 'artifactType', 'sessionId', 'version', 'supersedesVersion', 'createdAt', 'model', 'considered'];
    for (const sf of serverFields) {
      expect(decisionTemplate.outputSchema.fields.find(f => f.path === sf)).toBeUndefined();
    }
  });

  test('outputSchema does not contain supersedesVersion constraints', () => {
    for (const c of decisionTemplate.outputSchema.constraints) {
      expect(c).not.toMatch(/supersedesVersion/i);
    }
  });

  test('system prompt includes content schema field names', () => {
    expect(decisionTemplate.system).toContain('decision');
    expect(decisionTemplate.system).toContain('rationale');
    expect(decisionTemplate.system).toContain('closesSession');
  });

  test('system prompt mentions considered artifacts', () => {
    expect(decisionTemplate.system).toContain('considered');
  });

  test('system prompt documents closesSession default', () => {
    expect(decisionTemplate.system).toMatch(/closesSession.*defaults.*false/i);
  });

  test('system prompt has consistent section ordering', () => {
    const roleIdx = decisionTemplate.system.indexOf('## ROLE');
    const formatIdx = decisionTemplate.system.indexOf('## OUTPUT FORMAT');
    const rulesIdx = decisionTemplate.system.indexOf('## MANDATORY RULES');
    const schemaIdx = decisionTemplate.system.indexOf('## OUTPUT SCHEMA');
    const guidanceIdx = decisionTemplate.system.indexOf('## FIELD GUIDANCE');
    expect(roleIdx).toBeGreaterThanOrEqual(0);
    expect(formatIdx).toBeGreaterThanOrEqual(0);
    expect(rulesIdx).toBeGreaterThanOrEqual(0);
    expect(schemaIdx).toBeGreaterThanOrEqual(0);
    expect(guidanceIdx).toBeGreaterThanOrEqual(0);
    expect(roleIdx).toBeLessThan(formatIdx);
    expect(formatIdx).toBeLessThan(rulesIdx);
    expect(rulesIdx).toBeLessThan(schemaIdx);
    expect(schemaIdx).toBeLessThan(guidanceIdx);
  });

  test('user function renders artifacts to consider', () => {
    const result = decisionTemplate.user(mockContext);
    expect(result).toContain('ARTIFACTS TO CONSIDER');
    expect(result).toContain('plan-001');
    expect(result).toContain('critique-001');
  });

  test('user function renders workspace files with neutral delimiters', () => {
    const result = decisionTemplate.user(mockContext);
    expect(result).toContain('BEGIN_FILE path=src/main.ts');
    expect(result).toContain('END_FILE');
    expect(result).not.toContain('```');
  });

  test('user function renders problem description', () => {
    const result = decisionTemplate.user(mockContext);
    expect(result).toContain('Synthesize a decision');
  });

  test('user function renders session info', () => {
    const result = decisionTemplate.user(mockContext);
    expect(result).toContain('session-001');
  });

  test('user function handles empty artifacts', () => {
    const result = decisionTemplate.user(emptyContext);
    expect(result).not.toContain('ARTIFACTS TO CONSIDER');
  });

  test('user function handles empty workspace files', () => {
    const result = decisionTemplate.user(emptyContext);
    expect(result).not.toContain('BEGIN_FILE');
  });

  test('outputSchema has populated fields', () => {
    expect(decisionTemplate.outputSchema.fields.length).toBeGreaterThan(0);
  });
});
