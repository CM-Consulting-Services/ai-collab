// apps/service/src/provider/__fixtures__/plan-fixtures.ts
import type { ProviderResult } from '../types.js';

/**
 * Canonical plan artifact response fixture for Anthropic provider.
 * Content is a JSON string representing a valid PlanArtifact body
 * (excluding ArtifactBase fields which are added by the service layer).
 *
 * Used by Phase 9 orchestration tests.
 */
export const ANTHROPIC_PLAN_RESPONSE: ProviderResult<string> = {
  content: JSON.stringify({
    problemSummary: 'Implement user authentication flow for the web application',
    assumptions: ['OAuth 2.0 provider is available', 'Session store supports TTL'],
    unknowns: ['Expected concurrent session count'],
    hypotheses: [
      {
        id: 'H-1',
        statement: 'OAuth 2.0 authorization code flow will meet security requirements',
        falsification: {
          test: 'Attempt token theft via CSRF without PKCE',
          expectedIfTrue: 'PKCE prevents unauthorized token exchange',
          expectedIfFalse: 'Token can be exchanged without PKCE verification',
        },
      },
    ],
    steps: [
      {
        id: 'S-1',
        title: 'Configure OAuth 2.0 provider integration',
        details: 'Set up client credentials and callback URLs',
        produces: ['oauth-config'],
      },
    ],
  }),
  model: { vendor: 'anthropic', name: 'claude-sonnet-4-20250514' },
  usage: { inputTokens: 850, outputTokens: 420, latencyMs: 2100 },
};

/**
 * Canonical plan artifact response fixture for OpenAI provider.
 */
export const OPENAI_PLAN_RESPONSE: ProviderResult<string> = {
  content: JSON.stringify({
    problemSummary: 'Design a caching layer for the API gateway',
    assumptions: ['Redis is available as cache backend', 'Cache invalidation via TTL is acceptable'],
    unknowns: ['Cache hit ratio under production load'],
    hypotheses: [
      {
        id: 'H-1',
        statement: 'TTL-based invalidation provides sufficient freshness for API responses',
        falsification: {
          test: 'Measure stale response rate with 60s TTL under typical write frequency',
          expectedIfTrue: 'Stale rate below 1% for read-heavy endpoints',
          expectedIfFalse: 'Stale rate exceeds 5% causing user-visible inconsistency',
        },
      },
    ],
    steps: [
      {
        id: 'S-1',
        title: 'Implement cache middleware',
        details: 'Add Redis-backed cache middleware to API gateway',
        produces: ['cache-middleware'],
      },
    ],
  }),
  model: { vendor: 'openai', name: 'gpt-4o' },
  usage: { inputTokens: 780, outputTokens: 390, latencyMs: 1800 },
};
