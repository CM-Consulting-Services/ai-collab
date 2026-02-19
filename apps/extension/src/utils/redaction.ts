import type { OrchestrationRequest } from '@ai-collab/protocol';

/**
 * Redact sensitive data from orchestration request for logging.
 * Never log problem description or file contents.
 * All sizes computed in bytes via Buffer.byteLength.
 */
export function redactForLogging(request: OrchestrationRequest): Record<string, unknown> {
  return {
    sessionId: request.sessionId,
    problemDescriptionBytes: Buffer.byteLength(request.problemDescription, 'utf-8'),
    fileCount: request.workspaceContext?.files?.length ?? 0,
    totalFileBytes: calculateTotalBytes(request.workspaceContext?.files ?? []),
    modelConfig: request.modelConfig,
    providersCount: countProviders(request.providers),
    hasIdempotencyKey: !!request.idempotencyKey,
    flowPolicy: request.flowPolicy
  };
}

function calculateTotalBytes(files: Array<{ content: string }>): number {
  return files.reduce((sum, file) => sum + Buffer.byteLength(file.content, 'utf-8'), 0);
}

function countProviders(providers?: Record<string, unknown>): number {
  if (!providers) return 0;
  return Object.keys(providers).length;
}
