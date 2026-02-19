import type { ErrorCodeType } from '@ai-collab/protocol';
import type { RepositoryError } from '../repository/index.js';
import type { ServiceError } from './types.js';

const REPO_TO_SERVICE_CODE: Record<string, ErrorCodeType | undefined> = {
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
};

export function mapRepositoryError(repoError: RepositoryError): ServiceError {
  const errorCode = REPO_TO_SERVICE_CODE[repoError.code] ?? 'INTERNAL_ERROR';
  return { errorCode, message: repoError.message };
}
