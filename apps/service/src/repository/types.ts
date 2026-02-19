export type RepositoryErrorCode = 'NOT_FOUND' | 'CONFLICT';

export interface RepositoryError {
  readonly code: RepositoryErrorCode;
  readonly message: string;
}

export type RepositoryResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: RepositoryError };
