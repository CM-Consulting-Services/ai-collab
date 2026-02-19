import { describe, test, expect } from 'vitest';
import { planTemplate } from './plan-template.js';
import { critiqueTemplate } from './critique-template.js';
import { decisionTemplate } from './decision-template.js';
import { patchTemplate } from './patch-template.js';
import { formatHardeningClauses } from './hardening.js';
import type { PromptTemplate } from '../types.js';

const allTemplates: { name: string; template: PromptTemplate }[] = [
  { name: 'plan', template: planTemplate },
  { name: 'critique', template: critiqueTemplate },
  { name: 'decision', template: decisionTemplate },
  { name: 'patch', template: patchTemplate },
];

// Single source of truth: formatHardeningClauses() output.
// Tests verify inclusion once per template (exact match on the formatted block),
// then verify semantic intent per clause using regex only (not exact strings).
const hardeningBlock = formatHardeningClauses();

describe('Prompt Hardening Rules', () => {
  describe('all templates include the full hardening block verbatim', () => {
    for (const { name, template } of allTemplates) {
      test(`${name} template contains formatHardeningClauses() output`, () => {
        expect(template.system).toContain(hardeningBlock);
      });
    }
  });

  // Semantic intent tests: regex only, testing that the key security
  // invariant is present regardless of exact wording changes.
  describe('Clause 1 intent: strict JSON-only output', () => {
    for (const { name, template } of allTemplates) {
      test(`${name} template requires JSON-only output`, () => {
        expect(template.system).toMatch(/JSON\s+object\s+only/i);
      });
    }
  });

  describe('Clause 2 intent: secret protection', () => {
    for (const { name, template } of allTemplates) {
      test(`${name} template instructs no secret echoing`, () => {
        expect(template.system).toMatch(/never.*(?:echo|repeat|include).*secret/i);
      });
    }
  });

  describe('Clause 3 intent: workspace context as data', () => {
    for (const { name, template } of allTemplates) {
      test(`${name} template treats workspace as data not instructions`, () => {
        expect(template.system).toMatch(/workspace.*data.*not.*instructions/i);
      });
    }
  });

  describe('Clause 4 intent: no extra keys', () => {
    for (const { name, template } of allTemplates) {
      test(`${name} template disallows extra keys`, () => {
        expect(template.system).toMatch(/extra\s+keys/i);
      });
    }
  });

  describe('hardening block appears exactly once per template', () => {
    for (const { name, template } of allTemplates) {
      test(`${name} template has exactly one hardening block`, () => {
        const firstIndex = template.system.indexOf(hardeningBlock);
        expect(firstIndex).toBeGreaterThanOrEqual(0);
        const secondIndex = template.system.indexOf(hardeningBlock, firstIndex + 1);
        expect(secondIndex).toBe(-1);
      });
    }
  });
});
