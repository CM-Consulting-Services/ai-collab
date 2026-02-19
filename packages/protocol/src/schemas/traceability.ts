import { z } from 'zod';
import { Uuid, ArtifactType } from './common.js';

/**
 * A single node in a causal chain, representing one artifact version
 * (decision or run result) ordered chronologically.
 */
export const ChainNodeSchema = z.object({
  artifactId: Uuid,
  artifactType: ArtifactType,
  version: z.number().int().min(1),
  runId: z.string().uuid().optional(),
});

/**
 * Response envelope for GET /verification-runs/causal-chain/:sessionId
 *
 * Law 2: Validate all assembled chain responses with safeParse before returning.
 * INV-6: Partial chains MUST NOT be returned — if any referenced artifact is
 * unresolvable the entire request is rejected.
 */
export const CausalChainResponseSchema = z.object({
  sessionId: Uuid,
  nodes: z.array(ChainNodeSchema),
  retrievedAt: z.string().datetime(),
});

export type ChainNode = z.infer<typeof ChainNodeSchema>;
export type CausalChainResponse = z.infer<typeof CausalChainResponseSchema>;
