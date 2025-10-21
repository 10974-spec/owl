import * as vscode from 'vscode';
import { SessionManager } from './session-manager';
import { SyncEngine } from './sync-engine';
import { Recorder } from './recorder';
import { TerminalProxy } from './terminal-proxy';
import { UIPanel } from './ui-panel';

let sessionManager: SessionManager;
let syncEngine: SyncEngine;
let recorder: Recorder;
let terminalProxy: TerminalProxy;
let uiPanel: UIPanel;

export async function activate(context: vscode.ExtensionContext) {
  console.log('OWL Collaboration extension activated');

  // Initialize components
  sessionManager = new SessionManager(context);
  syncEngine = new SyncEngine(sessionManager);
  recorder = new Recorder(context);
  terminalProxy = new TerminalProxy(sessionManager, recorder);
  uiPanel = new UIPanel(context, sessionManager, syncEngine, terminalProxy);

  // Register commands
  const startSessionCommand = vscode.commands.registerCommand('owl.startSession', async () => {
    await sessionManager.startSession();
  });

  const joinSessionCommand = vscode.commands.registerCommand('owl.joinSession', async () => {
    await sessionManager.joinSession();
  });

  const stopSessionCommand = vscode.commands.registerCommand('owl.stopSession', async () => {
    await sessionManager.stopSession();
  });

  // Add to subscriptions
  context.subscriptions.push(
    startSessionCommand,
    joinSessionCommand,
    stopSessionCommand,
    sessionManager,
    syncEngine,
    recorder,
    terminalProxy,
    uiPanel
  );

  // Show UI panel
  uiPanel.show();
}

export function deactivate() {
  sessionManager?.stopSession();
  syncEngine?.disconnect();
  terminalProxy?.dispose();
}