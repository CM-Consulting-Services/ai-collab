import { describe, it, expect } from 'vitest';
import {
  renderArtifactHtml,
  renderArtifactContent,
  renderArtifactRef,
  renderPlanArtifact,
  renderCritiqueArtifact,
  renderDecisionArtifact,
  renderPatchArtifact
} from './artifact-renderer.js';
import type { RenderContext } from './artifact-renderer.js';
import type {
  Artifact,
  PlanArtifactType,
  CritiqueArtifactType,
  DecisionArtifactType,
  PatchArtifactType,
  ArtifactRefType
} from '@ai-collab/protocol';

describe('artifact-renderer', () => {
  const testNonce = 'test-nonce-123';
  const testCspSource = 'vscode-webview://test-source';

  describe('renderArtifactRef (14.1.3)', () => {
    const ref: ArtifactRefType = {
      artifactId: '550e8400-e29b-41d4-a716-446655440001',
      version: 3
    };

    it('renders known ref as clickable button with correct classes and data attributes (14.1.3-known)', () => {
      const knownRefs = new Set([`${ref.artifactId}@${ref.version}`]);
      const html = renderArtifactRef(ref, knownRefs);

      expect(html).toContain('artifact-ref-link');
      expect(html).not.toContain('artifact-ref-missing');
      expect(html).not.toContain('artifact-ref-unverified');
      expect(html).toContain(`data-artifact-id="${ref.artifactId}"`);
      expect(html).toContain(`data-version="${ref.version}"`);
      expect(html).toContain('<button');
      expect(html).not.toContain('(not found)');
    });

    it('renders missing ref as span with artifact-ref-missing class (14.1.3-missing)', () => {
      // knownRefs is a resolved Set, but key is absent
      const knownRefs = new Set<string>(['other-id@1']);
      const html = renderArtifactRef(ref, knownRefs);

      expect(html).toContain('artifact-ref-missing');
      expect(html).not.toContain('artifact-ref-link');
      expect(html).toContain('(not found)');
      expect(html).toContain('<span');
      expect(html).not.toContain('<button');
    });

    it('renders unverified ref as clickable button with artifact-ref-unverified class (14.1.3-unverified)', () => {
      // knownRefs === undefined — listSessionArtifacts failed
      const html = renderArtifactRef(ref, undefined);

      expect(html).toContain('artifact-ref-link');
      expect(html).toContain('artifact-ref-unverified');
      expect(html).not.toContain('artifact-ref-missing');
      expect(html).toContain('<button');
      expect(html).not.toContain('(not found)');
    });

    it('escapes XSS in artifactId for known ref (14.1.3-xss-known)', () => {
      const xssRef: ArtifactRefType = {
        artifactId: '<script>alert(1)</script>' as unknown as string,
        version: 1
      };
      const knownRefs = new Set([`${xssRef.artifactId}@${xssRef.version}`]);
      const html = renderArtifactRef(xssRef, knownRefs);

      expect(html).toContain('&lt;script&gt;');
      expect(html).not.toContain('<script>alert(1)</script>');
    });

    it('escapes XSS in artifactId for missing ref (14.1.3-xss-missing)', () => {
      const xssRef: ArtifactRefType = {
        artifactId: '<script>alert(1)</script>' as unknown as string,
        version: 1
      };
      const knownRefs = new Set<string>(); // empty set — key absent
      const html = renderArtifactRef(xssRef, knownRefs);

      expect(html).toContain('&lt;script&gt;');
      expect(html).not.toContain('<script>alert(1)</script>');
      expect(html).toContain('(not found)');
    });

    it('escapes XSS in artifactId for unverified ref (14.1.3-xss-unverified)', () => {
      const xssRef: ArtifactRefType = {
        artifactId: '<script>alert(1)</script>' as unknown as string,
        version: 1
      };
      const html = renderArtifactRef(xssRef, undefined);

      expect(html).toContain('&lt;script&gt;');
      expect(html).not.toContain('<script>alert(1)</script>');
    });

    it('interpolates version as number without escaping (14.1.3-version-numeric)', () => {
      const knownRefs = new Set([`${ref.artifactId}@${ref.version}`]);
      const html = renderArtifactRef(ref, knownRefs);

      expect(html).toContain(`data-version="${ref.version}"`);
      expect(html).toContain(`v${ref.version}`);
    });
  });

  describe('renderPlanArtifact', () => {
    it('renders plan artifact with all fields', () => {
      const plan: PlanArtifactType = {
        artifactId: 'plan-001',
        artifactType: 'plan',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        problemSummary: 'Test problem summary',
        assumptions: ['Assumption 1', 'Assumption 2'],
        unknowns: ['Unknown 1', 'Unknown 2'],
        hypotheses: [
          {
            statement: 'Hypothesis 1',
            falsification: {
              test: 'Test method',
              expectedIfTrue: 'Expected true outcome',
              expectedIfFalse: 'Expected false outcome'
            }
          }
        ],
        steps: [
          {
            title: 'Step 1',
            details: 'Step details',
            produces: ['output1', 'output2']
          }
        ]
      };

      const html = renderPlanArtifact(plan);

      expect(html).toContain('Test problem summary');
      expect(html).toContain('Assumption 1');
      expect(html).toContain('Assumption 2');
      expect(html).toContain('Unknown 1');
      expect(html).toContain('Unknown 2');
      expect(html).toContain('Hypothesis 1');
      expect(html).toContain('Test method');
      expect(html).toContain('Expected true outcome');
      expect(html).toContain('Expected false outcome');
      expect(html).toContain('Step 1');
      expect(html).toContain('Step details');
      expect(html).toContain('output1, output2');
    });

    it('renders plan artifact with minimal fields', () => {
      const plan: PlanArtifactType = {
        artifactId: 'plan-002',
        artifactType: 'plan',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        problemSummary: 'Minimal plan',
        assumptions: [],
        unknowns: [],
        hypotheses: [],
        steps: []
      };

      const html = renderPlanArtifact(plan);

      expect(html).toContain('Minimal plan');
      // Empty arrays should not render their sections
      expect(html).not.toContain('Assumptions</div>');
      expect(html).not.toContain('Unknowns</div>');
      expect(html).not.toContain('Steps</div>');
    });

    it('escapes XSS payloads in plan fields', () => {
      const plan: PlanArtifactType = {
        artifactId: 'plan-003',
        artifactType: 'plan',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        problemSummary: '<script>alert("xss")</script>',
        assumptions: ['<img src=x onerror=alert(1)>'],
        unknowns: ['<div onclick="evil()">click</div>'],
        hypotheses: [
          {
            statement: '<script>bad</script>',
            falsification: {
              test: '<iframe src="evil"></iframe>',
              expectedIfTrue: '<a href="javascript:void(0)">link</a>',
              expectedIfFalse: '<style>body{display:none}</style>'
            }
          }
        ],
        steps: [
          {
            title: '<b>bold</b>',
            details: '<i>italic</i>',
            produces: ['<u>underline</u>']
          }
        ]
      };

      const html = renderPlanArtifact(plan);

      // Verify HTML entities are escaped
      expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
      expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
      expect(html).toContain('&lt;div onclick=&quot;evil()&quot;&gt;click&lt;/div&gt;');
      expect(html).toContain('&lt;iframe src=&quot;evil&quot;&gt;&lt;/iframe&gt;');
      expect(html).toContain('&lt;a href=&quot;javascript:void(0)&quot;&gt;link&lt;/a&gt;');
      expect(html).toContain('&lt;style&gt;body{display:none}&lt;/style&gt;');
      expect(html).toContain('&lt;b&gt;bold&lt;/b&gt;');
      expect(html).toContain('&lt;i&gt;italic&lt;/i&gt;');
      expect(html).toContain('&lt;u&gt;underline&lt;/u&gt;');

      // Verify unescaped tags are NOT present
      expect(html).not.toContain('<script>alert');
      expect(html).not.toContain('<img src=x');
      expect(html).not.toContain('<iframe');
      // Verify javascript: is escaped (appears as &quot;javascript:void(0)&quot;)
      expect(html).toContain('&quot;javascript:void(0)&quot;');
    });
  });

  describe('renderCritiqueArtifact', () => {
    it('renders critique artifact with all fields', () => {
      const critique: CritiqueArtifactType = {
        artifactId: 'critique-001',
        artifactType: 'critique',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        target: {
          artifactId: 'plan-001',
          version: 1
        },
        summary: 'Critique summary',
        findings: [
          {
            category: 'logic',
            severity: 'high',
            statement: 'Finding statement',
            evidence: 'Evidence text',
            recommendation: 'Recommendation text'
          }
        ]
      };

      const html = renderCritiqueArtifact(critique);

      expect(html).toContain('plan-001');
      expect(html).toContain('v1');
      expect(html).toContain('Critique summary');
      expect(html).toContain('logic');
      expect(html).toContain('high');
      expect(html).toContain('Finding statement');
      expect(html).toContain('Evidence text');
      expect(html).toContain('Recommendation text');
    });

    it('renders critique artifact with optional fields missing', () => {
      const critique: CritiqueArtifactType = {
        artifactId: 'critique-002',
        artifactType: 'critique',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        target: {
          artifactId: 'plan-002',
          version: 2
        },
        summary: 'Minimal critique',
        findings: [
          {
            category: 'completeness',
            severity: 'low',
            statement: 'Minimal finding'
          }
        ]
      };

      const html = renderCritiqueArtifact(critique);

      expect(html).toContain('plan-002');
      expect(html).toContain('v2');
      expect(html).toContain('Minimal critique');
      expect(html).toContain('completeness');
      expect(html).toContain('low');
      expect(html).toContain('Minimal finding');
      // Optional fields should not appear
      expect(html).not.toContain('Evidence</div>');
      expect(html).not.toContain('Recommendation</div>');
    });

    it('escapes XSS payloads in critique fields', () => {
      const critique: CritiqueArtifactType = {
        artifactId: 'critique-003',
        artifactType: 'critique',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        target: {
          artifactId: '<script>xss</script>',
          version: 1
        },
        summary: '<img src=x onerror=alert(1)>',
        findings: [
          {
            category: '<b>bold</b>',
            severity: '<i>italic</i>',
            statement: '<script>bad</script>',
            evidence: '<iframe src="evil"></iframe>',
            recommendation: '<a href="javascript:void(0)">link</a>'
          }
        ]
      };

      const html = renderCritiqueArtifact(critique);

      expect(html).toContain('&lt;script&gt;xss&lt;/script&gt;');
      expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
      expect(html).toContain('&lt;b&gt;bold&lt;/b&gt;');
      expect(html).toContain('&lt;i&gt;italic&lt;/i&gt;');
      expect(html).toContain('&lt;script&gt;bad&lt;/script&gt;');
      expect(html).toContain('&lt;iframe src=&quot;evil&quot;&gt;&lt;/iframe&gt;');
      expect(html).toContain('&lt;a href=&quot;javascript:void(0)&quot;&gt;link&lt;/a&gt;');
    });
  });

  describe('renderDecisionArtifact', () => {
    it('renders decision artifact with all fields', () => {
      const decision: DecisionArtifactType = {
        artifactId: 'decision-001',
        artifactType: 'decision',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        decision: 'Approve the plan',
        rationale: 'The plan is sound',
        considered: [
          { artifactId: 'plan-001', version: 1 },
          { artifactId: 'critique-001', version: 1 }
        ],
        closesSession: true
      };

      const html = renderDecisionArtifact(decision);

      expect(html).toContain('Approve the plan');
      expect(html).toContain('The plan is sound');
      expect(html).toContain('plan-001');
      expect(html).toContain('critique-001');
      expect(html).toContain('v1');
      expect(html).toContain('Closes Session');
    });

    it('renders decision artifact without session closure', () => {
      const decision: DecisionArtifactType = {
        artifactId: 'decision-002',
        artifactType: 'decision',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        decision: 'Reject the plan',
        rationale: 'More work needed',
        considered: [
          { artifactId: 'plan-002', version: 1 }
        ],
        closesSession: false
      };

      const html = renderDecisionArtifact(decision);

      expect(html).toContain('Reject the plan');
      expect(html).toContain('More work needed');
      expect(html).toContain('plan-002');
      expect(html).not.toContain('Closes Session');
    });

    it('escapes XSS payloads in decision fields', () => {
      const decision: DecisionArtifactType = {
        artifactId: 'decision-003',
        artifactType: 'decision',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        decision: '<script>alert("xss")</script>',
        rationale: '<img src=x onerror=alert(1)>',
        considered: [
          { artifactId: '<iframe src="evil"></iframe>', version: 1 }
        ],
        closesSession: false
      };

      const html = renderDecisionArtifact(decision);

      expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
      expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
      expect(html).toContain('&lt;iframe src=&quot;evil&quot;&gt;&lt;/iframe&gt;');
    });
  });

  describe('renderPatchArtifact', () => {
    it('renders patch artifact with all fields', () => {
      const patch: PatchArtifactType = {
        artifactId: 'patch-001',
        artifactType: 'patch',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        summary: 'Fix bugs in module',
        appliesTo: {
          artifactId: 'plan-001',
          version: 1
        },
        targetFiles: [
          {
            path: '/src/main.ts',
            language: 'typescript',
            hunks: [
              {
                oldStart: 10,
                oldLines: 5,
                newStart: 10,
                newLines: 6,
                header: '@@ -10,5 +10,6 @@',
                lines: ['- old line', '+ new line']
              }
            ]
          },
          {
            path: '/src/utils.ts',
            hunks: [
              {
                oldStart: 1,
                oldLines: 3,
                newStart: 1,
                newLines: 3,
                header: '@@ -1,3 +1,3 @@',
                lines: ['  unchanged']
              }
            ]
          }
        ]
      };

      const html = renderPatchArtifact(patch);

      expect(html).toContain('Fix bugs in module');
      expect(html).toContain('plan-001');
      expect(html).toContain('v1');
      expect(html).toContain('/src/main.ts');
      expect(html).toContain('typescript');
      expect(html).toContain('1 hunk(s)');
      expect(html).toContain('/src/utils.ts');
    });

    it('renders patch artifact without language', () => {
      const patch: PatchArtifactType = {
        artifactId: 'patch-002',
        artifactType: 'patch',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        summary: 'Update config',
        appliesTo: {
          artifactId: 'plan-002',
          version: 2
        },
        targetFiles: [
          {
            path: '/config.json',
            hunks: []
          }
        ]
      };

      const html = renderPatchArtifact(patch);

      expect(html).toContain('Update config');
      expect(html).toContain('plan-002');
      expect(html).toContain('v2');
      expect(html).toContain('/config.json');
      expect(html).toContain('0 hunk(s)');
      expect(html).not.toContain('typescript');
      expect(html).not.toContain('javascript');
    });

    it('escapes XSS payloads in patch fields', () => {
      const patch: PatchArtifactType = {
        artifactId: 'patch-003',
        artifactType: 'patch',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        summary: '<script>alert("xss")</script>',
        appliesTo: {
          artifactId: '<img src=x onerror=alert(1)>',
          version: 1
        },
        targetFiles: [
          {
            path: '<iframe src="evil"></iframe>',
            language: '<script>bad</script>',
            hunks: []
          }
        ]
      };

      const html = renderPatchArtifact(patch);

      expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
      expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
      expect(html).toContain('&lt;iframe src=&quot;evil&quot;&gt;&lt;/iframe&gt;');
      expect(html).toContain('&lt;script&gt;bad&lt;/script&gt;');
    });
  });

  describe('renderArtifactContent', () => {
    it('dispatches to correct renderer for plan', () => {
      const plan: PlanArtifactType = {
        artifactId: 'plan-001',
        artifactType: 'plan',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        problemSummary: 'Test plan',
        assumptions: [],
        unknowns: [],
        hypotheses: [],
        steps: []
      };

      const html = renderArtifactContent(plan);

      expect(html).toContain('Test plan');
      expect(html).toContain('Problem Summary');
    });

    it('dispatches to correct renderer for critique', () => {
      const critique: CritiqueArtifactType = {
        artifactId: 'critique-001',
        artifactType: 'critique',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        target: { artifactId: 'plan-001', version: 1 },
        summary: 'Test critique',
        findings: []
      };

      const html = renderArtifactContent(critique);

      expect(html).toContain('Test critique');
      expect(html).toContain('Target');
    });

    it('dispatches to correct renderer for decision', () => {
      const decision: DecisionArtifactType = {
        artifactId: 'decision-001',
        artifactType: 'decision',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        decision: 'Test decision',
        rationale: 'Test rationale',
        considered: [],
        closesSession: false
      };

      const html = renderArtifactContent(decision);

      expect(html).toContain('Test decision');
      expect(html).toContain('Test rationale');
    });

    it('dispatches to correct renderer for patch', () => {
      const patch: PatchArtifactType = {
        artifactId: 'patch-001',
        artifactType: 'patch',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        summary: 'Test patch',
        appliesTo: { artifactId: 'plan-001', version: 1 },
        targetFiles: []
      };

      const html = renderArtifactContent(patch);

      expect(html).toContain('Test patch');
      expect(html).toContain('Applies To');
    });
  });

  describe('renderArtifactHtml', () => {
    it('generates complete HTML document with CSP', () => {
      const artifact: Artifact = {
        artifactId: 'test-001',
        artifactType: 'plan',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        problemSummary: 'Test problem',
        assumptions: [],
        unknowns: [],
        hypotheses: [],
        steps: []
      };

      const html = renderArtifactHtml(testCspSource, artifact, testNonce);

      // Verify HTML structure
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('<html lang="en">');
      expect(html).toContain('<head>');
      expect(html).toContain('<body>');

      // Verify CSP header uses generateCsp utility
      expect(html).toContain('Content-Security-Policy');
      expect(html).toContain(testCspSource);

      // Verify nonce is used for inline scripts and styles
      expect(html).toContain(`nonce="${testNonce}"`);

      // Verify artifact header
      expect(html).toContain('artifact-header');
      expect(html).toContain('artifact-type-badge');
      expect(html).toContain('plan');
      expect(html).toContain('test-001');
      expect(html).toContain('v1');

      // Verify artifact content
      expect(html).toContain('artifact-content');
      expect(html).toContain('Test problem');

      // Verify VS Code API acquisition
      expect(html).toContain('acquireVsCodeApi()');
    });

    it('escapes artifact ID in title', () => {
      const artifact: Artifact = {
        artifactId: '<script>alert("xss")</script>',
        artifactType: 'plan',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        problemSummary: 'Test',
        assumptions: [],
        unknowns: [],
        hypotheses: [],
        steps: []
      };

      const html = renderArtifactHtml(testCspSource, artifact, testNonce);

      expect(html).toContain('<title>Artifact &lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;</title>');
      expect(html).not.toContain('<title>Artifact <script>alert("xss")</script></title>');
    });

    it('uses generateCsp utility for CSP header', () => {
      const artifact: Artifact = {
        artifactId: 'test-002',
        artifactType: 'critique',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        target: { artifactId: 'plan-001', version: 1 },
        summary: 'Test critique',
        findings: []
      };

      const html = renderArtifactHtml(testCspSource, artifact, testNonce);

      // Verify CSP contains expected directives from generateCsp
      expect(html).toContain("default-src 'none'");
      expect(html).toContain(`img-src ${testCspSource}`);
      expect(html).toContain(`style-src ${testCspSource} 'nonce-${testNonce}'`);
      expect(html).toContain(`script-src ${testCspSource}`);
    });

    it('contains no onclick= attributes in rendered HTML (14.1.3-no-onclick)', () => {
      const artifact: Artifact = {
        artifactId: 'critique-001',
        artifactType: 'critique',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        target: { artifactId: '550e8400-e29b-41d4-a716-446655440001', version: 1 },
        summary: 'Test critique',
        findings: []
      };

      const html = renderArtifactHtml(testCspSource, artifact, testNonce);

      expect(html).not.toContain('onclick=');
    });

    it('script block contains version in posted message (14.1.3-script-version)', () => {
      const artifact: Artifact = {
        artifactId: 'test-001',
        artifactType: 'plan',
        version: 1,
        sessionId: 'session-001',
        createdAt: '2024-01-01T00:00:00Z',
        problemSummary: 'Test problem',
        assumptions: [],
        unknowns: [],
        hypotheses: [],
        steps: []
      };

      const html = renderArtifactHtml(testCspSource, artifact, testNonce);

      // Script block should contain the event delegation handler posting version
      expect(html).toContain('version:');
      expect(html).toContain('parseInt(');
      expect(html).toContain("'navigate'");
    });

    it('renders all artifact types through complete flow', () => {
      const artifacts: Artifact[] = [
        {
          artifactId: 'plan-001',
          artifactType: 'plan',
          version: 1,
          sessionId: 'session-001',
          createdAt: '2024-01-01T00:00:00Z',
          problemSummary: 'Plan test',
          assumptions: [],
          unknowns: [],
          hypotheses: [],
          steps: []
        },
        {
          artifactId: 'critique-001',
          artifactType: 'critique',
          version: 1,
          sessionId: 'session-001',
          createdAt: '2024-01-01T00:00:00Z',
          target: { artifactId: 'plan-001', version: 1 },
          summary: 'Critique test',
          findings: []
        },
        {
          artifactId: 'decision-001',
          artifactType: 'decision',
          version: 1,
          sessionId: 'session-001',
          createdAt: '2024-01-01T00:00:00Z',
          decision: 'Decision test',
          rationale: 'Rationale test',
          considered: [],
          closesSession: false
        },
        {
          artifactId: 'patch-001',
          artifactType: 'patch',
          version: 1,
          sessionId: 'session-001',
          createdAt: '2024-01-01T00:00:00Z',
          summary: 'Patch test',
          appliesTo: { artifactId: 'plan-001', version: 1 },
          targetFiles: []
        }
      ];

      artifacts.forEach(artifact => {
        const html = renderArtifactHtml(testCspSource, artifact, testNonce);

        expect(html).toContain('<!DOCTYPE html>');
        expect(html).toContain(artifact.artifactType);
        expect(html).toContain(artifact.artifactId);
      });
    });
  });

  // ---------------------------------------------------------------------------
  // WBS 14.1.4: Version Navigation Tests
  // ---------------------------------------------------------------------------

  describe('version navigation controls (14.1.4)', () => {
    /** Minimal v1 plan artifact for use as base in all version nav tests. */
    const basePlan: Artifact = {
      artifactId: 'plan-nav-001',
      artifactType: 'plan',
      version: 1,
      sessionId: 'session-nav',
      createdAt: '2024-01-01T00:00:00Z',
      problemSummary: 'Nav test plan',
      assumptions: [],
      unknowns: [],
      hypotheses: [],
      steps: []
    };

    it('renders version dropdown with correct ids and options from versionOptions (14.1.4-dropdown)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }, { version: 2, supersedesVersion: 1 }, { version: 3, supersedesVersion: 2 }],
      };
      const html = renderArtifactHtml(testCspSource, basePlan, testNonce, context);

      expect(html).toContain('id="artifact-version-select"');
      expect(html).toContain('<option value="1"');
      expect(html).toContain('<option value="2"');
      expect(html).toContain('<option value="3"');
    });

    it('marks the current version as selected in dropdown (14.1.4-dropdown-selected)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }, { version: 2, supersedesVersion: 1 }],
      };
      const html = renderArtifactHtml(testCspSource, basePlan, testNonce, context);

      // v1 is current version → should be selected
      expect(html).toContain('<option value="1" selected>');
      expect(html).not.toContain('<option value="2" selected>');
    });

    it('renders Previous and Next button ids (14.1.4-button-ids)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }, { version: 2, supersedesVersion: 1 }],
      };
      const html = renderArtifactHtml(testCspSource, basePlan, testNonce, context);

      expect(html).toContain('id="artifact-version-prev"');
      expect(html).toContain('id="artifact-version-next"');
    });

    it('disables Previous at lowest version and enables Next (14.1.4-prev-disabled-lowest)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }, { version: 2, supersedesVersion: 1 }],
      };
      const html = renderArtifactHtml(testCspSource, basePlan, testNonce, context);

      // At version 1 (lowest): Previous is disabled, Next is enabled
      expect(html).toContain('id="artifact-version-prev" disabled');
      expect(html).not.toContain('id="artifact-version-next" disabled');
    });

    it('enables Previous and disables Next at highest version (14.1.4-next-disabled-highest)', () => {
      // Artifact at version 2 (highest in list)
      const v2Artifact: Artifact = {
        ...basePlan,
        artifactId: 'plan-nav-002',
        version: 2,
        supersedesVersion: 1,
      };
      const context: RenderContext = {
        versionOptions: [{ version: 1 }, { version: 2, supersedesVersion: 1 }],
      };
      const html = renderArtifactHtml(testCspSource, v2Artifact, testNonce, context);

      // At version 2 (highest): Next is disabled, Previous is enabled
      expect(html).not.toContain('id="artifact-version-prev" disabled');
      expect(html).toContain('id="artifact-version-next" disabled');
    });

    it('both Previous and Next disabled when only one version exists (14.1.4-single-version)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }],
      };
      const html = renderArtifactHtml(testCspSource, basePlan, testNonce, context);

      expect(html).toContain('id="artifact-version-prev" disabled');
      expect(html).toContain('id="artifact-version-next" disabled');
    });

    it('enables both Previous and Next at middle version (14.1.4-middle-version)', () => {
      const v2Artifact: Artifact = {
        ...basePlan,
        artifactId: 'plan-nav-mid',
        version: 2,
        supersedesVersion: 1,
      };
      const context: RenderContext = {
        versionOptions: [
          { version: 1 },
          { version: 2, supersedesVersion: 1 },
          { version: 3, supersedesVersion: 2 }
        ],
      };
      const html = renderArtifactHtml(testCspSource, v2Artifact, testNonce, context);

      // At version 2 (middle): neither disabled
      expect(html).not.toContain('id="artifact-version-prev" disabled');
      expect(html).not.toContain('id="artifact-version-next" disabled');
    });

    describe('diff indicator (14.1.4-diff)', () => {
      it('shows "v1 (initial)" for version 1 (14.1.4-diff-initial)', () => {
        const context: RenderContext = {
          versionOptions: [{ version: 1 }],
        };
        const html = renderArtifactHtml(testCspSource, basePlan, testNonce, context);

        expect(html).toContain('v1 (initial)');
      });

      it('shows "vN (supersedes vM)" when supersedesVersion present (14.1.4-diff-supersedes)', () => {
        const v2Artifact: Artifact = {
          ...basePlan,
          artifactId: 'plan-nav-supersedes',
          version: 2,
          supersedesVersion: 1,
        };
        const context: RenderContext = {
          versionOptions: [{ version: 1 }, { version: 2, supersedesVersion: 1 }],
        };
        const html = renderArtifactHtml(testCspSource, v2Artifact, testNonce, context);

        expect(html).toContain('v2 (supersedes v1)');
      });

      it('shows "vN (missing supersedes metadata)" for version>1 without supersedesVersion (14.1.4-diff-missing)', () => {
        // This artifact has version 2 but no supersedesVersion — defensive fallback
        const v2NoSupersedes: Artifact = {
          ...basePlan,
          artifactId: 'plan-nav-missing',
          version: 2,
          // supersedesVersion intentionally absent — TypeScript allows optional field to be omitted
        } as Artifact;
        const context: RenderContext = {
          versionOptions: [{ version: 2 }],
        };
        const html = renderArtifactHtml(testCspSource, v2NoSupersedes, testNonce, context);

        expect(html).toContain('v2 (missing supersedes metadata)');
      });
    });

    it('renders version-list-unverified indicator when versionListUnverified is true (14.1.4-unverified)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }],
        versionListUnverified: true,
      };
      const html = renderArtifactHtml(testCspSource, basePlan, testNonce, context);

      expect(html).toContain('version-list-unverified');
      expect(html).toContain('version list unavailable');
    });

    it('does not render unverified indicator when versionListUnverified is false (14.1.4-verified)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }],
        versionListUnverified: false,
      };
      const html = renderArtifactHtml(testCspSource, basePlan, testNonce, context);

      expect(html).not.toContain('version list unavailable');
    });

    it('contains no onclick= attributes in rendered HTML (14.1.4-no-onclick)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }, { version: 2, supersedesVersion: 1 }],
      };
      const html = renderArtifactHtml(testCspSource, basePlan, testNonce, context);

      expect(html).not.toContain('onclick=');
    });

    it('script block wires select change to navigate with numeric version (14.1.4-script-select)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }, { version: 2, supersedesVersion: 1 }],
      };
      const html = renderArtifactHtml(testCspSource, basePlan, testNonce, context);

      // Script must use addEventListener for the select change
      expect(html).toContain("addEventListener('change'");
      expect(html).toContain("kind: 'navigate'");
      expect(html).toContain('parseInt(');
    });

    it('script block wires prev button click to navigate to adjacent lower version (14.1.4-script-prev)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }, { version: 2, supersedesVersion: 1 }],
      };
      const html = renderArtifactHtml(testCspSource, basePlan, testNonce, context);

      // Script must use addEventListener for the prev button
      expect(html).toContain('artifact-version-prev');
      expect(html).toContain("addEventListener('click'");
      // Must guard against disabled state
      expect(html).toContain('prevBtn');
    });

    it('script block wires next button click to navigate to adjacent higher version (14.1.4-script-next)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }, { version: 2, supersedesVersion: 1 }],
      };
      const html = renderArtifactHtml(testCspSource, basePlan, testNonce, context);

      // Script must use addEventListener for the next button
      expect(html).toContain('artifact-version-next');
      expect(html).toContain('nextBtn');
    });

    it('versionList JSON in script matches versionOptions input (14.1.4-script-versionlist)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }, { version: 3, supersedesVersion: 1 }, { version: 5, supersedesVersion: 3 }],
      };
      const html = renderArtifactHtml(testCspSource, basePlan, testNonce, context);

      // The versionList in the script should be the numeric versions from versionOptions
      expect(html).toContain('[1,3,5]');
    });

    it('artifactId is embedded correctly in script for navigate payloads (14.1.4-script-artifactid)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }],
      };
      const html = renderArtifactHtml(testCspSource, basePlan, testNonce, context);

      // JSON.stringify embeds the artifactId in the script
      expect(html).toContain(JSON.stringify(basePlan.artifactId));
    });

    it('uses default single-version context when no context provided (14.1.4-default-context)', () => {
      const html = renderArtifactHtml(testCspSource, basePlan, testNonce);

      // Default context: single option for current version
      expect(html).toContain('id="artifact-version-select"');
      expect(html).toContain('<option value="1"');
      expect(html).toContain('id="artifact-version-prev" disabled');
      expect(html).toContain('id="artifact-version-next" disabled');
    });
  });

  // ---------------------------------------------------------------------------
  // WBS 14.3.x: Chain Visualization Tests
  // ---------------------------------------------------------------------------

  describe('chain visualization (14.3.x)', () => {
    const planArtifact: Artifact = {
      artifactId: 'aaaaaaaa-0000-0000-0000-000000000001',
      artifactType: 'plan',
      version: 1,
      sessionId: 'session-chain',
      createdAt: '2026-02-16T00:00:00.000Z',
      problemSummary: 'Chain test plan',
      assumptions: [],
      unknowns: [],
      hypotheses: [],
      steps: []
    };
    const critiqueArtifact: Artifact = {
      artifactId: 'bbbbbbbb-0000-0000-0000-000000000002',
      artifactType: 'critique',
      version: 1,
      sessionId: 'session-chain',
      createdAt: '2026-02-16T00:01:00.000Z',
      target: { artifactId: planArtifact.artifactId, version: 1 },
      summary: 'Chain test critique',
      findings: []
    };
    const testChain: Artifact[] = [planArtifact, critiqueArtifact];

    it('renders chain-visualization nav element when chain and currentArtifactId provided (14.3.x-chain-renders)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }],
        chain: testChain,
        currentArtifactId: planArtifact.artifactId
      };
      const html = renderArtifactHtml(testCspSource, planArtifact, testNonce, context);

      expect(html).toContain('<nav class="chain-visualization"');
      expect(html).toContain('class="chain-node');
    });

    it('does not render chain nav element when no chain in context (14.3.x-no-chain)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }]
      };
      const html = renderArtifactHtml(testCspSource, planArtifact, testNonce, context);

      // Check that no chain nav HTML element appears (CSS class names in style block are fine)
      expect(html).not.toContain('<nav class="chain-visualization"');
      expect(html).not.toContain('class="chain-node"');
    });

    it('highlights current artifact with chain-node--current class (14.3.x-current-highlight)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }],
        chain: testChain,
        currentArtifactId: planArtifact.artifactId
      };
      const html = renderArtifactHtml(testCspSource, planArtifact, testNonce, context);

      expect(html).toContain('chain-node--current');
    });

    it('renders data-artifact-id and data-artifact-version on chain nodes (14.3.x-data-attrs)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }],
        chain: testChain,
        currentArtifactId: planArtifact.artifactId
      };
      const html = renderArtifactHtml(testCspSource, planArtifact, testNonce, context);

      expect(html).toContain(`data-artifact-id="${planArtifact.artifactId}"`);
      expect(html).toContain(`data-artifact-version="${planArtifact.version}"`);
      expect(html).toContain(`data-artifact-id="${critiqueArtifact.artifactId}"`);
    });

    it('script block contains chain-node click delegation posting navigate message (14.3.x-script-navigate)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }],
        chain: testChain,
        currentArtifactId: planArtifact.artifactId
      };
      const html = renderArtifactHtml(testCspSource, planArtifact, testNonce, context);

      // Script must delegate chain-node clicks via addEventListener (not onclick)
      expect(html).toContain('.chain-node');
      expect(html).toContain('dataset.artifactId');
      expect(html).toContain('dataset.artifactVersion');
      expect(html).toContain("kind: 'navigate'");
      expect(html).not.toContain('onclick=');
    });

    it('chain-node navigate payload uses parseInt for version (14.3.x-script-version-int)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }],
        chain: testChain,
        currentArtifactId: planArtifact.artifactId
      };
      const html = renderArtifactHtml(testCspSource, planArtifact, testNonce, context);

      // Chain node handler must parse version as integer
      expect(html).toContain('parseInt(el.dataset.artifactVersion, 10)');
    });

    it('does not render chain nav element when only currentArtifactId without chain (14.3.x-no-partial)', () => {
      const context: RenderContext = {
        versionOptions: [{ version: 1 }],
        currentArtifactId: planArtifact.artifactId
        // chain is undefined
      };
      const html = renderArtifactHtml(testCspSource, planArtifact, testNonce, context);

      // Check that no chain nav HTML element appears (CSS class names in style block are fine)
      expect(html).not.toContain('<nav class="chain-visualization"');
      expect(html).not.toContain('class="chain-node"');
    });
  });
});
