// apps/service/src/provider/__fixtures__/critique-fixtures.ts
import type { ProviderResult } from '../types.js';

/**
 * Canonical critique artifact response fixture for Anthropic provider.
 * Content is a JSON string representing a valid CritiqueArtifact body
 * (excluding ArtifactBase fields and target ref, which are added by the service layer).
 */
export const ANTHROPIC_CRITIQUE_RESPONSE: ProviderResult<string> = {
  content: JSON.stringify({
    summary: 'The authentication plan has gaps in session management and lacks CSRF protection details',
    findings: [
      {
        id: 'F-1',
        category: 'security',
        statement: 'No CSRF protection mechanism specified for the OAuth callback',
        evidence: 'Plan step S-1 mentions callback URLs but does not specify state parameter or PKCE usage',
        recommendation: 'Add explicit PKCE or state parameter validation to the OAuth flow',
        severity: 'high',
      },
      {
        id: 'F-2',
        category: 'gap',
        statement: 'Session expiration policy not defined',
        recommendation: 'Define explicit session TTL and refresh token rotation policy',
        severity: 'medium',
      },
    ],
  }),
  model: { vendor: 'anthropic', name: 'claude-sonnet-4-20250514' },
  usage: { inputTokens: 1200, outputTokens: 380, latencyMs: 1900 },
};

/**
 * Canonical critique artifact response fixture for OpenAI provider.
 */
export const OPENAI_CRITIQUE_RESPONSE: ProviderResult<string> = {
  content: JSON.stringify({
    summary: 'The caching plan lacks cache invalidation strategy beyond TTL and does not address thundering herd',
    findings: [
      {
        id: 'F-1',
        category: 'risk',
        statement: 'Thundering herd problem not addressed when cache entries expire simultaneously',
        evidence: 'All cache entries use the same 60s TTL without jitter',
        recommendation: 'Add jitter to TTL values or implement request coalescing',
        severity: 'high',
      },
      {
        id: 'F-2',
        category: 'assumption',
        statement: 'Assumption that Redis availability is guaranteed is not validated',
        recommendation: 'Define fallback behavior when Redis is unavailable',
        severity: 'medium',
      },
    ],
  }),
  model: { vendor: 'openai', name: 'gpt-4o' },
  usage: { inputTokens: 1100, outputTokens: 350, latencyMs: 1700 },
};
