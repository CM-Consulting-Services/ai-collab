import * as vscode from 'vscode';
import { registerCommands, registerCreateSessionCommand, registerRefreshSessionsCommand, registerStartOrchestrationCommand, artifactQuickOpen, registerStartVerificationRunCommand } from './commands';
import { registerSessionCommands } from './commands/session-commands.js';
import { createStatusBarController } from './ui/status-bar';
import { HttpClient, SessionClient, FetchTransportAdapter, ArtifactClient, HealthCheck, OrchestrationClient } from './api';
import { ConfigManager, VSCodeConfigSource } from './config';
import { SessionTreeProvider, SessionDetailView, OrchestrationFormView, OrchestrationProgressView, ArtifactViewerBase, PatchReviewPanel } from './views';
import { VerificationRunSubmitView } from './views/verification-run-submit-view.js';
import { applyPatchCommand } from './commands/apply-patch.js';
import { previewPatchCommand } from './commands/preview-patch.js';
import { FilterState, FilterComponent } from './views/artifact-filter/index.js';
import { HealthCheckService } from './services/health-check-service.js';
import { NotificationService } from './services/notification-service.js';
import { OrchestrationService } from './services/orchestration-service.js';
import { WorkspaceContextBuilder } from './services/workspace-context-builder.js';
import { VSCodeFilesystem } from './services/vscode-filesystem.js';
import { ContextPicker } from './components/context-picker.js';
import { setConnectionState } from './commands/require-online.js';
import { formatUnknownError } from './shared/session-ui.js';

/**
 * Runtime state owner - created in activate(), owns all disposable resources
 */
interface ExtensionRuntime {
  outputChannel: vscode.OutputChannel;
  statusBarController: {
    setConnectionState: (state: ConnectionState) => void;
  };
  sessionDetailView: SessionDetailView;
}

import { ConnectionState } from './types';

let runtime: ExtensionRuntime | undefined;

/**
 * Extension activation hook
 * Called when VS Code loads the extension (onStartupFinished)
 */
export async function activate(context: vscode.ExtensionContext): Promise<void> {
  try {
    // Create output channel for logging
    const outputChannel = vscode.window.createOutputChannel('AI Collaboration');
    context.subscriptions.push(outputChannel);

    outputChannel.appendLine('[AI Collab] Extension activating...');

    // Create configuration manager
    const configSource = new VSCodeConfigSource();
    const configManager = new ConfigManager(configSource, configSource);
    context.subscriptions.push(configManager);
    outputChannel.appendLine('[AI Collab] Configuration manager initialized');

    // Create HTTP client and API clients
    const serviceUrl = configManager.getServiceUrl();
    const transport = new FetchTransportAdapter();
    const httpClient = new HttpClient(serviceUrl, transport);
    const sessionClient = new SessionClient(httpClient);
    const artifactClient = new ArtifactClient(httpClient);
    const orchestrationClient = new OrchestrationClient(httpClient);
    const healthCheck = new HealthCheck(httpClient);
    outputChannel.appendLine(`[AI Collab] API clients initialized (service: ${serviceUrl})`);

    // Create session tree provider
    const sessionTreeProvider = new SessionTreeProvider(
      sessionClient,
      configManager,
      outputChannel
    );
    context.subscriptions.push(sessionTreeProvider);

    // Register tree view (per UF-12.1-2: use correct array structure for views contribution)
    const treeView = vscode.window.createTreeView('ai-collab-sessions', {
      treeDataProvider: sessionTreeProvider
    });
    context.subscriptions.push(treeView);
    outputChannel.appendLine('[AI Collab] Session tree view registered');

    // WBS 14.4.x: Create filter state and filter component
    const filterState = new FilterState(context);
    const filterComponent = new FilterComponent(filterState, (_types) => {
      // Filter change callback — future: could trigger panel refresh
      outputChannel.appendLine('[AI Collab] Artifact filter updated');
    });
    // Initialize filter from persisted state (fire-and-forget; non-blocking)
    void filterComponent.initialize().catch((error: unknown) => {
      outputChannel.appendLine(`[AI Collab] Filter init failed: ${formatUnknownError(error)}`);
    });

    // WBS 14.4.x: Create artifact viewer base
    const artifactViewerBase = new ArtifactViewerBase(context.extensionUri, artifactClient);

    // Create session detail view (WBS 12.2.x + 13.4.x + 14.4.x)
    const sessionDetailView = new SessionDetailView(
      context.extensionUri,
      sessionClient,
      artifactClient,
      orchestrationClient, // WBS 13.4.x: Flow history
      outputChannel,
      filterComponent // WBS 14.4.x: Artifact type filter
    );

    // Register session detail view command (WBS 12.2.x)
    context.subscriptions.push(
      vscode.commands.registerCommand('aiCollab.showSessionDetail', async (sessionId: string) => {
        await sessionDetailView.showWebview(sessionId);
      })
    );
    outputChannel.appendLine('[AI Collab] Session detail view registered');

    // WBS 14.4.x: Register bridge command for opening artifact by ID+version
    context.subscriptions.push(
      vscode.commands.registerCommand('aiCollab.openArtifact', async (artifactId: string, version?: number) => {
        try {
          await artifactViewerBase.show(artifactId, version);
        } catch (error: unknown) {
          const errorMessage = formatUnknownError(error);
          vscode.window.showErrorMessage(`Failed to open artifact: ${errorMessage}`);
        }
      })
    );
    outputChannel.appendLine('[AI Collab] Artifact viewer bridge command registered');

    // WBS 14.4.x: Register quick open artifact command
    context.subscriptions.push(
      vscode.commands.registerCommand('ai-collab.quickOpenArtifact', async () => {
        try {
          // Get all sessions to find a current context — use latest artifact list from active panel
          // For now, list all artifacts across sessions by prompting for session context
          // Since we don't have a "current session" singleton, we show a notice when no session is active
          await vscode.window.showInformationMessage(
            'Use "View Details" on a session to access Quick Open Artifact from that session.'
          );
        } catch (error: unknown) {
          const errorMessage = formatUnknownError(error);
          vscode.window.showErrorMessage(`Quick open artifact failed: ${errorMessage}`);
        }
      })
    );
    outputChannel.appendLine('[AI Collab] Quick open artifact command registered');

    // WBS 15.1.x: Register patch review/apply commands
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';

    context.subscriptions.push(
      vscode.commands.registerCommand('ai-collab.openPatchReview', async (artifactId: string) => {
        try {
          const result = await artifactClient.getArtifact(artifactId);
          if (!result.ok) {
            void vscode.window.showErrorMessage(`Failed to fetch patch: ${result.error.message}`);
            return;
          }
          const artifact = result.data;
          if (artifact.artifactType !== 'patch') {
            void vscode.window.showErrorMessage(`Artifact ${artifactId} is not a patch artifact`);
            return;
          }
          await PatchReviewPanel.show(artifact, context, outputChannel);
        } catch (error: unknown) {
          const errorMessage = formatUnknownError(error);
          void vscode.window.showErrorMessage(`Failed to open patch review: ${errorMessage}`);
        }
      })
    );

    context.subscriptions.push(
      vscode.commands.registerCommand(
        'ai-collab.applyPatch',
        async (patch: import('@ai-collab/protocol').Patch, selection: Map<string, Set<number>>) => {
          try {
            await applyPatchCommand(patch, selection, workspaceRoot, outputChannel);
          } catch (error: unknown) {
            const errorMessage = formatUnknownError(error);
            void vscode.window.showErrorMessage(`Apply patch failed: ${errorMessage}`);
          }
        }
      )
    );

    context.subscriptions.push(
      vscode.commands.registerCommand(
        'ai-collab.previewPatch',
        async (patch: import('@ai-collab/protocol').Patch, selection: Map<string, Set<number>>) => {
          try {
            await previewPatchCommand(patch, selection, workspaceRoot, outputChannel);
          } catch (error: unknown) {
            const errorMessage = formatUnknownError(error);
            void vscode.window.showErrorMessage(`Preview patch failed: ${errorMessage}`);
          }
        }
      )
    );
    outputChannel.appendLine('[AI Collab] Patch review/apply commands registered');

    // Create notification service (WBS 12.3.3 - injectable for testability)
    const notificationService = new NotificationService();
    outputChannel.appendLine('[AI Collab] Notification service initialized');

    // Create orchestration service (WBS 11.5.x)
    const orchestrationService = new OrchestrationService(
      orchestrationClient,
      configManager
    );
    outputChannel.appendLine('[AI Collab] Orchestration service initialized');

    // Subscribe to context settings changes (WBS 15.3.x)
    const contextSettingsListener = configManager.onContextSettingsChanged(settings => {
      outputChannel.appendLine(
        `[Extension] Context settings updated: maxFiles=${settings.maxFiles}, ` +
        `maxFileSizeBytes=${settings.maxFileSizeBytes}, captureTimeoutMs=${settings.captureTimeoutMs}ms`
      );
      // Settings are automatically used in next context capture via getContextSettings()
    });
    context.subscriptions.push(contextSettingsListener);
    outputChannel.appendLine('[AI Collab] Context settings change listener registered');

    // Create filesystem adapter (WBS 13.1.1)
    const filesystem = new VSCodeFilesystem();

    // Create workspace context builder (WBS 13.1.1)
    const workspaceContextBuilder = new WorkspaceContextBuilder(
      configManager,
      filesystem
    );
    outputChannel.appendLine('[AI Collab] Workspace context builder initialized');

    // Create context picker component (WBS 13.1.x)
    const contextPicker = new ContextPicker();

    // Create orchestration progress view (WBS 13.2.x)
    const orchestrationProgressView = new OrchestrationProgressView(
      context.extensionUri,
      orchestrationClient,
      outputChannel
    );
    outputChannel.appendLine('[AI Collab] Orchestration progress view initialized');

    // Create orchestration form view (WBS 13.1.x + 13.2.x)
    const orchestrationFormView = new OrchestrationFormView(
      context,
      orchestrationService,
      workspaceContextBuilder,
      configManager,
      filesystem,
      contextPicker,
      orchestrationProgressView,
      outputChannel
    );
    context.subscriptions.push(orchestrationFormView);
    outputChannel.appendLine('[AI Collab] Orchestration form view initialized');

    // Track connection state for command availability
    let isOnline = false;

    // Create status bar controller (pass context as dependency)
    const statusBarController = createStatusBarController(context);
    outputChannel.appendLine('[AI Collab] Status bar initialized');

    // Register new session-related commands
    context.subscriptions.push(
      registerCreateSessionCommand(context, sessionClient, sessionTreeProvider, outputChannel)
    );
    context.subscriptions.push(
      registerRefreshSessionsCommand(context, sessionTreeProvider)
    );
    outputChannel.appendLine('[AI Collab] Session commands registered');

    // Register start orchestration command (WBS 13.1.x + 13.2.x)
    context.subscriptions.push(
      registerStartOrchestrationCommand(context, orchestrationFormView, orchestrationProgressView, outputChannel)
    );
    outputChannel.appendLine('[AI Collab] Start orchestration command registered');

    // WBS 18.1.x: Create verification run submit view and register command
    const verificationRunSubmitView = new VerificationRunSubmitView(
      context.extensionUri,
      httpClient,
      outputChannel
    );
    context.subscriptions.push(
      registerStartVerificationRunCommand(context, verificationRunSubmitView, outputChannel)
    );
    outputChannel.appendLine('[AI Collab] Start verification run command registered');

    // Register session context menu commands (WBS 12.3.2)
    registerSessionCommands(
      context,
      sessionClient,
      sessionTreeProvider,
      sessionDetailView,
      notificationService,
      outputChannel,
      () => isOnline
    );
    outputChannel.appendLine('[AI Collab] Session context menu commands registered');

    // Register legacy commands (pass output channel as dependency)
    registerCommands(context, outputChannel);
    outputChannel.appendLine('[AI Collab] Legacy commands registered');

    // Create and start health check service (WBS 12.4.x)
    const healthCheckService = new HealthCheckService(healthCheck, 10000);
    context.subscriptions.push(healthCheckService);

    // Wire health check status to status bar and offline gating
    healthCheckService.onStatusChange(state => {
      statusBarController.setConnectionState(state);
      setConnectionState(state);
      isOnline = state === 'connected';
      outputChannel.appendLine(`[AI Collab] Connection state changed: ${state}`);
    });

    // Wire health check status to tree provider refresh
    healthCheckService.onStatusChange(() => {
      void sessionTreeProvider.refresh();
    });

    healthCheckService.start();
    outputChannel.appendLine('[AI Collab] Health check service started');

    // Store runtime state
    runtime = {
      outputChannel,
      statusBarController,
      sessionDetailView
    };

    outputChannel.appendLine('[AI Collab] Extension activated successfully');
  } catch (error: unknown) {
    const errorMessage = formatUnknownError(error);
    const outputChannel = vscode.window.createOutputChannel('AI Collaboration');
    outputChannel.appendLine(`[AI Collab] Activation failed: ${errorMessage}`);
    vscode.window.showErrorMessage(`AI Collab extension failed to activate: ${errorMessage}`);
    throw error;
  }
}

/**
 * Extension deactivation hook
 * Called when VS Code unloads the extension
 */
export function deactivate(): void {
  if (runtime?.outputChannel) {
    runtime.outputChannel.appendLine('[AI Collab] Extension deactivating...');
    // Cleanup handled automatically via context.subscriptions
  }
  runtime = undefined;
}
