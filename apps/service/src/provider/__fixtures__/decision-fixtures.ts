// apps/service/src/provider/__fixtures__/decision-fixtures.ts
import type { ProviderResult } from '../types.js';

/**
 * Canonical decision artifact response fixture for Anthropic provider.
 * Content is a JSON string representing a valid DecisionArtifact body
 * (excluding ArtifactBase fields and considered refs, which are added by the service layer).
 */
export const ANTHROPIC_DECISION_RESPONSE: ProviderResult<string> = {
  content: JSON.stringify({
    decision: 'Adopt OAuth 2.0 with PKCE for the authentication flow',
    rationale: 'PKCE addresses the CSRF vulnerability identified in critique F-1 without requiring server-side state for the authorization flow. Session TTL will be set to 24 hours with refresh token rotation.',
    closesSession: false,
  }),
  model: { vendor: 'anthropic', name: 'claude-sonnet-4-20250514' },
  usage: { inputTokens: 950, outputTokens: 180, latencyMs: 1400 },
};

/**
 * Canonical decision artifact response fixture for OpenAI provider.
 */
export const OPENAI_DECISION_RESPONSE: ProviderResult<string> = {
  content: JSON.stringify({
    decision: 'Implement cache middleware with jittered TTL and request coalescing',
    rationale: 'Jittered TTL prevents thundering herd by spreading expiration times. Request coalescing ensures only one origin request per cache key during repopulation. Redis unavailability falls back to passthrough mode.',
    closesSession: false,
  }),
  model: { vendor: 'openai', name: 'gpt-4o' },
  usage: { inputTokens: 900, outputTokens: 160, latencyMs: 1300 },
};
