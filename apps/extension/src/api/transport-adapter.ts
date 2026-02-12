/**
 * Transport adapter abstraction (UF-2).
 * Allows injecting mocked transport for tests.
 * Uses fetch as default (Node-compatible, no axios dependency).
 */

export interface RequestOptions {
  method: 'GET' | 'POST';
  url: string;
  headers?: Record<string, string>;
  body?: unknown;
  signal?: AbortSignal;
}

export interface TransportAdapter {
  request(options: RequestOptions): Promise<Response>;
}

/**
 * Fetch-based transport adapter (default implementation).
 * Uses the standard fetch API available in Node 18+.
 */
export class FetchTransportAdapter implements TransportAdapter {
  async request(options: RequestOptions): Promise<Response> {
    const { method, url, headers, body, signal } = options;

    const init: RequestInit = {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      signal,
    };

    if (body !== undefined) {
      init.body = JSON.stringify(body);
    }

    return fetch(url, init);
  }
}
