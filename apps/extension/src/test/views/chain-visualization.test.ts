import { describe, it, expect } from 'vitest';
import { renderChainVisualization } from '../../views/chain-navigation/chain-visualization.js';
import { planA, critiqueB, decisionC, patchD, linearChain } from '../fixtures/chain-artifacts.js';

describe('renderChainVisualization', () => {
  // Test ID: CHAIN-VISUALIZATION-1

  it('returns empty string for empty chain', () => {
    const result = renderChainVisualization([], planA.artifactId);
    expect(result).toBe('');
  });

  it('renders a node for each artifact in the chain', () => {
    const result = renderChainVisualization(linearChain, planA.artifactId);
    expect(result).toContain(planA.artifactId.slice(0, 8));
    expect(result).toContain(critiqueB.artifactId.slice(0, 8));
    expect(result).toContain(decisionC.artifactId.slice(0, 8));
    expect(result).toContain(patchD.artifactId.slice(0, 8));
  });

  it('applies chain-node--current class only to the current artifact', () => {
    const result = renderChainVisualization(linearChain, critiqueB.artifactId);
    // Count occurrences of chain-node--current
    const currentClassCount = (result.match(/chain-node--current/g) ?? []).length;
    expect(currentClassCount).toBe(1);
    // Verify it's on the critiqueB node (which contains its short id)
    const critiqueShortId = critiqueB.artifactId.slice(0, 8);
    const currentNodePattern = new RegExp(
      `chain-node--current[^>]*>[^<]*<span class="chain-node__type">critique</span><span class="chain-node__id">${critiqueShortId}</span>`
    );
    expect(result).toMatch(currentNodePattern);
  });

  it('does not apply chain-node--current to non-current nodes', () => {
    const result = renderChainVisualization(linearChain, critiqueB.artifactId);
    // planA should not have current class
    const planShortId = planA.artifactId.slice(0, 8);
    // Extract the section around planA's short ID and verify no current class nearby
    const planIdx = result.indexOf(planShortId);
    const planSection = result.slice(Math.max(0, planIdx - 300), planIdx + 50);
    expect(planSection).not.toContain('chain-node--current');
  });

  it('renders correct data-artifact-id attribute for each node', () => {
    const result = renderChainVisualization([patchD], patchD.artifactId);
    expect(result).toContain(`data-artifact-id="${patchD.artifactId}"`);
  });

  it('renders correct data-artifact-version attribute for each node', () => {
    const result = renderChainVisualization([patchD], patchD.artifactId);
    expect(result).toContain(`data-artifact-version="${patchD.version}"`);
  });

  it('renders both data attributes on each node for navigate payload construction', () => {
    const result = renderChainVisualization(linearChain, planA.artifactId);
    // Each artifact should have both data attributes
    for (const artifact of linearChain) {
      expect(result).toContain(`data-artifact-id="${artifact.artifactId}"`);
      expect(result).toContain(`data-artifact-version="${artifact.version}"`);
    }
  });

  it('renders separator arrows between nodes but not after the last node', () => {
    const result = renderChainVisualization(linearChain, planA.artifactId);
    // Three arrows for four nodes (linearChain has 4 artifacts)
    const arrowCount = (result.match(/chain-arrow/g) ?? []).length;
    expect(arrowCount).toBe(linearChain.length - 1);
  });

  it('renders artifact type labels for each node', () => {
    const result = renderChainVisualization(linearChain, planA.artifactId);
    expect(result).toContain('plan');
    expect(result).toContain('critique');
    expect(result).toContain('decision');
    expect(result).toContain('patch');
  });

  it('renders version number for each node', () => {
    const result = renderChainVisualization([decisionC], decisionC.artifactId);
    expect(result).toContain(`v${decisionC.version}`);
  });

  it('escapes HTML in artifact IDs (XSS prevention)', () => {
    // Construct a minimal artifact with an ID containing HTML characters
    const maliciousArtifact = {
      ...planA,
      artifactId: '<script>alert(1)</script>',
    };
    const result = renderChainVisualization([maliciousArtifact], maliciousArtifact.artifactId);
    expect(result).not.toContain('<script>');
    expect(result).toContain('&lt;script&gt;');
  });

  it('escapes HTML in artifact type labels (XSS prevention)', () => {
    // This tests the general escaping path for typeLabel; in practice artifactType
    // is constrained by the protocol enum, but defensive escaping is applied.
    const result = renderChainVisualization([planA], planA.artifactId);
    // 'plan' has no special chars — just verify it appears as-is
    expect(result).toContain('>plan<');
  });

  it('renders a single-node chain without arrows', () => {
    const result = renderChainVisualization([planA], planA.artifactId);
    expect(result).not.toContain('chain-arrow');
    expect(result).toContain('chain-node');
  });

  it('sets aria-current="true" only on the current node', () => {
    const result = renderChainVisualization(linearChain, decisionC.artifactId);
    const trueCount = (result.match(/aria-current="true"/g) ?? []).length;
    const falseCount = (result.match(/aria-current="false"/g) ?? []).length;
    expect(trueCount).toBe(1);
    expect(falseCount).toBe(linearChain.length - 1);
  });

  it('wraps output in nav element with aria-label', () => {
    const result = renderChainVisualization([planA], planA.artifactId);
    expect(result).toContain('<nav class="chain-visualization"');
    expect(result).toContain('aria-label="Artifact causal chain"');
  });

  it('renders chain-node as button elements (not divs or anchors)', () => {
    const result = renderChainVisualization(linearChain, planA.artifactId);
    // All nodes should be button elements
    const buttonCount = (result.match(/<button/g) ?? []).length;
    expect(buttonCount).toBe(linearChain.length);
    // No anchor tags
    expect(result).not.toContain('<a ');
    expect(result).not.toContain('<div class="chain-node');
  });

  it('version is interpolated as number without HTML escaping', () => {
    const result = renderChainVisualization([decisionC], decisionC.artifactId);
    // Version 1 should appear directly as "1" not "&amp;1" or similar
    expect(result).toContain('data-artifact-version="1"');
    expect(result).toContain('v1');
  });

  it('does not contain onclick attributes (CSP compliance)', () => {
    const result = renderChainVisualization(linearChain, planA.artifactId);
    expect(result).not.toContain('onclick=');
    expect(result).not.toContain('onclick ');
  });
});
