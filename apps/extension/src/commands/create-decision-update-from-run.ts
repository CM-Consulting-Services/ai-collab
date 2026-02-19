/**
 * Command: Create Decision Update From Run
 *
 * Creates a new version of a decision artifact (vN+1) by citing a verification
 * run result as evidence. Dispatched from the verification run detail view when
 * the user triggers the decision update action.
 *
 * Law 1: All types from @ai-collab/protocol — no inline type declarations.
 * Law 2: Run context validated with DecisionUpdateInputSchema.safeParse before
 *         forwarding to service. ArtifactClient response also validated with
 *         safeParse before reading the version field.
 * Law 3: Extension remains display-only — the service makes all decisions.
 *         This command only collects context and forwards a validated payload.
 * Law 4: Explicit update chain shown via evidenceRunId in the payload.
 *
 * WBS 19.3.x
 */

import * as vscode from 'vscode';
import type { DecisionArtifactType } from '@ai-collab/protocol';
import {
  DecisionUpdateInputSchema,
  DecisionArtifact,
  ErrEnvelope,
  OkEnvelope,
} from '@ai-collab/protocol';
import type { ArtifactClient } from '../api/artifact-client.js';
import type { ApiResult } from '../api/errors.js';

/**
 * Input context received from the run result view.
 * Validated with DecisionUpdateInputSchema.safeParse before forwarding (Law 2).
 */
export interface RunDecisionUpdateContext {
  /** ID of the verification run to cite as evidence */
  runId: string;
  /** ID of the decision artifact to create a new version of */
  decisionArtifactId: string;
}

/**
 * Dependencies for the createDecisionUpdateFromRun command.
 * Separated for testability.
 */
export interface CreateDecisionUpdateDeps {
  artifactClient: ArtifactClient;
  serviceBaseUrl: string;
  outputChannel: vscode.OutputChannel;
}

/**
 * Registers the createDecisionUpdateFromRun command.
 *
 * @param context - Extension context for subscription management
 * @param deps - Command dependencies (clients, channels)
 * @returns Disposable for the registered command
 */
export function registerCreateDecisionUpdateFromRunCommand(
  context: vscode.ExtensionContext,
  deps: CreateDecisionUpdateDeps
): vscode.Disposable {
  const disposable = vscode.commands.registerCommand(
    'ai-collab.createDecisionUpdateFromRun',
    async (runContext: RunDecisionUpdateContext) => {
      await executeCreateDecisionUpdateFromRun(runContext, deps);
    }
  );
  context.subscriptions.push(disposable);
  return disposable;
}

/**
 * Core implementation of the createDecisionUpdateFromRun command.
 * Exported separately for direct invocation from the detail view and for testing.
 *
 * @param runContext - Run context from the detail view
 * @param deps - Command dependencies
 */
export async function executeCreateDecisionUpdateFromRun(
  runContext: RunDecisionUpdateContext,
  deps: CreateDecisionUpdateDeps
): Promise<void> {
  const { artifactClient, serviceBaseUrl, outputChannel } = deps;

  outputChannel.appendLine('[CreateDecisionUpdateFromRun] Command invoked');

  try {
    // Step 1: Validate the incoming context — runId and decisionArtifactId must be present
    if (!runContext || !runContext.decisionArtifactId || !runContext.runId) {
      const msg = 'Invalid run context: decisionArtifactId and runId are required';
      outputChannel.appendLine(`[CreateDecisionUpdateFromRun] Validation error: ${msg}`);
      void vscode.window.showErrorMessage(`Decision update failed: ${msg}`);
      return;
    }

    // Step 2: Fetch the current decision artifact to get its version (Law 2 — safeParse required)
    outputChannel.appendLine(
      `[CreateDecisionUpdateFromRun] Fetching decision artifact: ${runContext.decisionArtifactId}`
    );

    const artifactResult = await artifactClient.getArtifact(runContext.decisionArtifactId);
    if (!artifactResult.ok) {
      const msg = artifactResult.error.message;
      outputChannel.appendLine(`[CreateDecisionUpdateFromRun] Artifact fetch failed: ${msg}`);
      void vscode.window.showErrorMessage(
        `Decision update failed: could not retrieve decision artifact — ${msg}`
      );
      return;
    }

    // Law 2: Validate the fetched artifact with safeParse before reading the version field.
    // Do NOT cast or directly access fields from unvalidated API data.
    const artifactParse = DecisionArtifact.safeParse(artifactResult.data);
    if (!artifactParse.success) {
      const msg = artifactParse.error.issues.map(i => i.message).join('; ');
      outputChannel.appendLine(
        `[CreateDecisionUpdateFromRun] Artifact schema validation failed: ${msg}`
      );
      void vscode.window.showErrorMessage(
        `Decision update failed: decision artifact has unexpected shape — ${msg}`
      );
      return;
    }

    const fetchedDecision: DecisionArtifactType = artifactParse.data;
    const targetVersion = fetchedDecision.version + 1;

    // Step 3: Construct and validate the DecisionUpdateInput payload (Law 2)
    const rawPayload = {
      targetArtifactId: runContext.decisionArtifactId,
      targetVersion,
      evidenceRunId: runContext.runId,
    };

    const payloadParse = DecisionUpdateInputSchema.safeParse(rawPayload);
    if (!payloadParse.success) {
      const msg = payloadParse.error.issues.map(i => i.message).join('; ');
      outputChannel.appendLine(
        `[CreateDecisionUpdateFromRun] Payload validation failed: ${msg}`
      );
      void vscode.window.showErrorMessage(
        `Decision update failed: invalid payload — ${msg}`
      );
      return;
    }

    // Step 4: Call the service PATCH /artifacts/decision endpoint with the validated payload.
    // HttpClient only supports GET and POST, so we use fetch directly (same pattern as
    // OrchestrationClient.startOrchestrationSSE which also uses raw fetch for its endpoint).
    outputChannel.appendLine(
      `[CreateDecisionUpdateFromRun] Calling PATCH /artifacts/decision ` +
      `(artifact=${payloadParse.data.targetArtifactId}, version=${payloadParse.data.targetVersion})`
    );

    const patchResult = await patchDecision(serviceBaseUrl, payloadParse.data);

    if (!patchResult.ok) {
      const msg = patchResult.error.message;
      const code = patchResult.error.errorCode;
      outputChannel.appendLine(
        `[CreateDecisionUpdateFromRun] Service call failed: [${code}] ${msg}`
      );
      void vscode.window.showErrorMessage(
        `Decision update failed: [${code}] ${msg}`
      );
      return;
    }

    // Step 5: Success — notify user and trigger view refresh
    outputChannel.appendLine(
      `[CreateDecisionUpdateFromRun] Decision updated successfully: ` +
      `artifact=${patchResult.data.artifactId}, version=${patchResult.data.version}`
    );

    void vscode.window.showInformationMessage(
      `Decision updated to version ${patchResult.data.version} with run evidence attached.`
    );

    // Refresh artifact viewer if it is open (display-only — no state advance here)
    void vscode.commands.executeCommand('ai-collab.refreshArtifact', runContext.decisionArtifactId);

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    outputChannel.appendLine(`[CreateDecisionUpdateFromRun] Unexpected error: ${message}`);
    void vscode.window.showErrorMessage(`Decision update failed: ${message}`);
  }
}

/**
 * Makes a PATCH /artifacts/decision request to the service.
 *
 * Uses raw fetch because HttpClient only exposes GET and POST.
 * Follows the same error-response pattern as the rest of the API layer:
 * - 200 OkEnvelope → { ok: true, data: DecisionArtifactType }
 * - Error envelope → { ok: false, error: ApiError }
 *
 * Law 2: Response is validated with OkEnvelope(DecisionArtifact).safeParse before
 *         reading any fields.
 *
 * @param baseUrl - Service base URL (e.g. "http://localhost:3000")
 * @param payload - Validated DecisionUpdateInput
 * @returns ApiResult with the new DecisionArtifactType on success
 */
async function patchDecision(
  baseUrl: string,
  payload: import('@ai-collab/protocol').DecisionUpdateInput
): Promise<ApiResult<DecisionArtifactType>> {
  const url = new URL('/artifacts/decision', baseUrl).toString();

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    return {
      ok: false,
      error: {
        errorCode: 'INTERNAL_ERROR',
        message: err instanceof Error ? err.message : 'Network error calling PATCH /artifacts/decision',
      },
    };
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    return {
      ok: false,
      error: {
        errorCode: 'INTERNAL_ERROR',
        message: 'Failed to parse PATCH /artifacts/decision response as JSON',
      },
    };
  }

  if (response.ok) {
    // Law 2: Validate success response with safeParse before reading fields
    const envelope = OkEnvelope(DecisionArtifact).safeParse(json);
    if (!envelope.success) {
      return {
        ok: false,
        error: {
          errorCode: 'INTERNAL_ERROR',
          message: 'PATCH /artifacts/decision response did not match expected schema',
        },
      };
    }
    return { ok: true, data: envelope.data.data };
  }

  // Error path: parse ErrEnvelope to get structured error code
  const errEnvelope = ErrEnvelope.safeParse(json);
  if (errEnvelope.success) {
    return {
      ok: false,
      error: {
        errorCode: errEnvelope.data.error.errorCode,
        message: errEnvelope.data.error.message,
        statusCode: response.status,
        details: errEnvelope.data.error.details as Record<string, unknown> | undefined,
      },
    };
  }

  return {
    ok: false,
    error: {
      errorCode: 'INTERNAL_ERROR',
      message: `PATCH /artifacts/decision failed with HTTP ${response.status}`,
      statusCode: response.status,
    },
  };
}
