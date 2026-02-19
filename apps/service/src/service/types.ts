import type { ErrorCodeType } from '@ai-collab/protocol';
export type { DecisionUpdateInput } from '@ai-collab/protocol';

export interface ServiceError {
  readonly errorCode: ErrorCodeType;
  readonly message: string;
  readonly details?: Record<string, unknown>;
}

export type ServiceResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: ServiceError };

/** Minimal logger interface compatible with pino/Fastify's request.log */
export interface Logger {
  info(obj: object, msg?: string): void;
  warn(obj: object, msg?: string): void;
  error(obj: object, msg?: string): void;
}

/** No-op logger for when logging is not provided */
export const noopLogger: Logger = {
  info: () => {},
  warn: () => {},
  error: () => {},
};
