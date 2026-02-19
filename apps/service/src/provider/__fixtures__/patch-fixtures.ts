// apps/service/src/provider/__fixtures__/patch-fixtures.ts
import type { ProviderResult } from '../types.js';

/**
 * Canonical patch artifact response fixture for Anthropic provider.
 * Content is a JSON string representing a valid PatchArtifact body
 * (excluding ArtifactBase fields and appliesTo ref, which are added by the service layer).
 */
export const ANTHROPIC_PATCH_RESPONSE: ProviderResult<string> = {
  content: JSON.stringify({
    summary: 'Add PKCE support to OAuth authentication flow',
    targetFiles: [
      {
        path: 'src/auth/oauth.ts',
        language: 'typescript',
        hunks: [
          {
            oldRange: { start: 15, count: 3 },
            newRange: { start: 15, count: 8 },
            oldContent: 'const authUrl = buildAuthUrl(clientId, redirectUri);\nreturn redirect(authUrl);',
            newContent: 'const codeVerifier = generateCodeVerifier();\nconst codeChallenge = await computeCodeChallenge(codeVerifier);\nconst authUrl = buildAuthUrl(clientId, redirectUri, {\n  codeChallenge,\n  codeChallengeMethod: \'S256\',\n});\nstoreCodeVerifier(session, codeVerifier);\nreturn redirect(authUrl);',
          },
        ],
      },
    ],
  }),
  model: { vendor: 'anthropic', name: 'claude-sonnet-4-20250514' },
  usage: { inputTokens: 1400, outputTokens: 520, latencyMs: 2800 },
};

/**
 * Canonical patch artifact response fixture for OpenAI provider.
 */
export const OPENAI_PATCH_RESPONSE: ProviderResult<string> = {
  content: JSON.stringify({
    summary: 'Add jittered TTL and request coalescing to cache middleware',
    targetFiles: [
      {
        path: 'src/middleware/cache.ts',
        language: 'typescript',
        hunks: [
          {
            oldRange: { start: 42, count: 2 },
            newRange: { start: 42, count: 5 },
            oldContent: 'const ttl = DEFAULT_TTL;\nawait redis.set(key, value, \'EX\', ttl);',
            newContent: 'const jitter = Math.floor(Math.random() * JITTER_RANGE);\nconst ttl = DEFAULT_TTL + jitter;\nawait redis.set(key, value, \'EX\', ttl);\nlogger.debug({ key, ttl, jitter }, \'cache entry stored with jittered TTL\');',
          },
        ],
      },
    ],
  }),
  model: { vendor: 'openai', name: 'gpt-4o' },
  usage: { inputTokens: 1300, outputTokens: 480, latencyMs: 2500 },
};
