import type {
  OrchestrationRequestType,
  OrchestrationResponseType,
  OrchestrationStreamEventType
} from '@ai-collab/protocol';
import {
  OrchestrationRequest,
  OrchestrationResponse,
  OrchestrationStreamEvent
} from '@ai-collab/protocol';
import { HttpClient } from './http-client.js';
import type { ApiResult } from './errors.js';
import { createApiError } from './errors.js';
import { validateSessionId } from './validation.js';

/**
 * Orchestration client with Node-compatible SSE support (UF-1).
 * Uses fetch streaming instead of EventSource (not guaranteed in Node).
 */
export class OrchestrationClient {
  constructor(private readonly http: HttpClient) {}

  /**
   * Starts orchestration with SSE stream.
   * UF-1: Node-compatible streaming using async iteration over fetch ReadableStream.
   * @param request - Orchestration request
   * @yields OrchestrationStreamEvent objects
   */
  async *startOrchestrationSSE(
    request: OrchestrationRequestType
  ): AsyncIterable<OrchestrationStreamEventType> {
    // Validate request
    const validationError = validateSessionId(request.sessionId);
    if (validationError) {
      yield {
        kind: 'error',
        seq: 0,
        ts: new Date().toISOString(),
        flowId: '00000000-0000-0000-0000-000000000000',
        sessionId: request.sessionId,
        data: {
          errorCode: 'VALIDATION_ERROR',
          message: validationError.error.message
        }
      } as OrchestrationStreamEventType;
      return;
    }

    // Validate request body against schema
    const requestParse = OrchestrationRequest.safeParse(request);
    if (!requestParse.success) {
      yield {
        kind: 'error',
        seq: 0,
        ts: new Date().toISOString(),
        flowId: '00000000-0000-0000-0000-000000000000',
        sessionId: request.sessionId,
        data: {
          errorCode: 'VALIDATION_ERROR',
          message: `Invalid orchestration request: ${requestParse.error.message}`
        }
      } as OrchestrationStreamEventType;
      return;
    }

    // Make SSE request using fetch (UF-1: Node-compatible)
    try {
      const url = new URL('/orchestrate/sse', this.getBaseUrl()).toString();

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
        },
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        yield {
          kind: 'error',
          seq: 0,
          ts: new Date().toISOString(),
          flowId: '00000000-0000-0000-0000-000000000000',
          sessionId: request.sessionId,
          data: {
            errorCode: 'INTERNAL_ERROR',
            message: `SSE request failed: HTTP ${response.status}`
          }
        } as OrchestrationStreamEventType;
        return;
      }

      if (!response.body) {
        yield {
          kind: 'error',
          seq: 0,
          ts: new Date().toISOString(),
          flowId: '00000000-0000-0000-0000-000000000000',
          sessionId: request.sessionId,
          data: {
            errorCode: 'INTERNAL_ERROR',
            message: 'No response body in SSE stream'
          }
        } as OrchestrationStreamEventType;
        return;
      }

      // Read SSE stream (UF-1: Node-compatible using ReadableStream)
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          // Decode chunk and add to buffer
          buffer += decoder.decode(value, { stream: true });

          // Process complete SSE messages
          const lines = buffer.split('\n');
          buffer = lines.pop() || ''; // Keep incomplete line in buffer

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6); // Remove 'data: ' prefix

              try {
                const json = JSON.parse(data);
                const event = OrchestrationStreamEvent.safeParse(json);

                if (event.success) {
                  yield event.data;

                  // Stop iteration on 'done' event
                  if (event.data.kind === 'done') {
                    return;
                  }
                } else {
                  // Invalid event shape - yield error but continue
                  console.warn('Invalid SSE event shape:', event.error);
                }
              } catch (parseError) {
                // JSON parse error - yield error but continue
                console.warn('Failed to parse SSE data:', parseError);
              }
            }
          }
        }
      } finally {
        reader.releaseLock();
      }
    } catch (error) {
      yield {
        kind: 'error',
        seq: 0,
        ts: new Date().toISOString(),
        flowId: '00000000-0000-0000-0000-000000000000',
        sessionId: request.sessionId,
        data: {
          errorCode: 'INTERNAL_ERROR',
          message: error instanceof Error ? error.message : 'Unknown error'
        }
      } as OrchestrationStreamEventType;
    }
  }

  /**
   * Starts orchestration with synchronous response.
   * @param request - Orchestration request
   * @returns ApiResult with orchestration response
   */
  async startOrchestrationSync(
    request: OrchestrationRequestType
  ): Promise<ApiResult<OrchestrationResponseType>> {
    // Validate request
    const validationError = validateSessionId(request.sessionId);
    if (validationError) {
      return validationError;
    }

    // Validate request body against schema
    const requestParse = OrchestrationRequest.safeParse(request);
    if (!requestParse.success) {
      return {
        ok: false,
        error: createApiError(
          'VALIDATION_ERROR',
          `Invalid orchestration request: ${requestParse.error.message}`
        )
      };
    }

    return this.http.post('/orchestrate/sync', request, OrchestrationResponse);
  }

  /**
   * Gets the base URL from the HTTP client (private helper).
   * This is a workaround to access the baseURL for SSE requests.
   */
  private getBaseUrl(): string {
    // Access the private baseURL from http client via reflection
    // In production, this should be passed explicitly or the HttpClient should expose it
    return (this.http as any).baseURL || 'http://localhost:3000';
  }
}
