// Centralized flow validation for WBS 9.4

import type { ServiceResult } from '../service/types.js';
import type { OrchestrationFlow } from './flow-types.js';

/**
 * Validates a flow definition before execution.
 * Checks for:
 * - Non-empty steps array
 * - Unique step IDs (no duplicates)
 * - All dependency references exist in steps array
 * - No self-dependencies (step cannot depend on itself)
 *
 * @param flow - Flow to validate
 * @returns Success result if valid, VALIDATION_ERROR with precise message if invalid
 */
export function validateFlow(flow: OrchestrationFlow): ServiceResult<void> {
  // Check 1: Non-empty steps
  if (flow.steps.length === 0) {
    return {
      ok: false,
      error: {
        errorCode: 'VALIDATION_ERROR',
        message: 'Flow must have at least one step',
        details: { flowId: flow.flowId },
      },
    };
  }

  // Check 2: Unique step IDs
  const stepIds = new Set<string>();
  for (const step of flow.steps) {
    if (stepIds.has(step.stepId)) {
      return {
        ok: false,
        error: {
          errorCode: 'VALIDATION_ERROR',
          message: `Duplicate step ID '${step.stepId}' in flow`,
          details: { flowId: flow.flowId, duplicateStepId: step.stepId },
        },
      };
    }
    stepIds.add(step.stepId);
  }

  // Check 3: All dependency references exist
  for (const step of flow.steps) {
    for (const depId of step.dependsOn) {
      if (!stepIds.has(depId)) {
        return {
          ok: false,
          error: {
            errorCode: 'VALIDATION_ERROR',
            message: `Step '${step.stepId}' depends on unknown step '${depId}'`,
            details: { flowId: flow.flowId, stepId: step.stepId, unknownDependency: depId },
          },
        };
      }
    }
  }

  // Check 4: No self-dependencies
  for (const step of flow.steps) {
    if (step.dependsOn.includes(step.stepId)) {
      return {
        ok: false,
        error: {
          errorCode: 'VALIDATION_ERROR',
          message: `Step '${step.stepId}' cannot depend on itself`,
          details: { flowId: flow.flowId, stepId: step.stepId },
        },
      };
    }
  }

  return { ok: true, data: undefined };
}
