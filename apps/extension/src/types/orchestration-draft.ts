/**
 * WBS 13.4.x: Orchestration request draft type
 * UF-13.4-14: Explicit type for re-orchestration prefill
 *
 * This type is used when pre-filling the orchestration form from a previous flow.
 * It explicitly excludes system fields that should be regenerated on submit.
 */

import type { OrchestrationRequestType } from '@ai-collab/protocol';

/**
 * Draft orchestration request for UI prefill.
 * Excludes system fields:
 * - idempotencyKey: Will be regenerated on submit
 * - sessionId: Will be provided separately (not prefilled)
 */
export type OrchestrationRequestDraft = Omit<
  OrchestrationRequestType,
  'idempotencyKey' | 'sessionId'
>;

/**
 * Converts a full orchestration request to a draft for prefill.
 * Strips system fields that should not be reused.
 *
 * @param request - Full orchestration request from flow detail
 * @returns Draft request suitable for form prefill
 */
export function toRequestDraft(
  request: OrchestrationRequestType
): OrchestrationRequestDraft {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { idempotencyKey, sessionId, ...draft } = request;
  return draft;
}
