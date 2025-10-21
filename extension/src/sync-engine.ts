import * as vscode from 'vscode';
import * as Y from 'yjs';
import { WebrtcProvider } from 'y-webrtc';
import { SessionManager } from './session-manager';
import { FileEdit } from '../../../shared/types';

export class SyncEngine implements vscode.Disposable {
  private ydoc: Y.Doc | null = null;
  private provider: WebrtcProvider | null = null;
  private fileEdits: Map<string, Y.Text> = new Map();

  constructor(private sessionManager: SessionManager) {
    this.setupFileWatchers();
  }

  private setupFileWatchers() {
    // Watch for file changes in workspace
    const watcher = vscode.workspace.createFileSystemWatcher('**/*');
    
    watcher.onDidChange(uri => this.handleFileChange(uri));
    watcher.onDidCreate(uri => this.handleFileCreate(uri));
    watcher.onDidDelete(uri => this.handleFileDelete(uri));
  }

  private async handleFileChange(uri: vscode.Uri) {
    if (!this.ydoc) return;

    const content = await vscode.workspace.fs.readFile(uri);
    const text = Buffer.from(content).toString('utf8');
    const relativePath = vscode.workspace.asRelativePath(uri);

    let ytext = this.fileEdits.get(relativePath);
    if (!ytext) {
      ytext = this.ydoc.getText(relativePath);
      this.fileEdits.set(relativePath, ytext);
    }

    // Apply changes using Y.js
    ytext.delete(0, ytext.length);
    ytext.insert(0, text);
  }

  private handleFileCreate(uri: vscode.Uri) {
    const relativePath = vscode.workspace.asRelativePath(uri);
    this.sessionManager.sendFileEdit({
      type: 'create',
      filePath: relativePath,
      timestamp: Date.now()
    });
  }

  private handleFileDelete(uri: vscode.Uri) {
    const relativePath = vscode.workspace.asRelativePath(uri);
    this.sessionManager.sendFileEdit({
      type: 'delete',
      filePath: relativePath,
      timestamp: Date.now()
    });
  }

  connect(sessionId: string) {
    this.ydoc = new Y.Doc();
    
    // Use Y.js WebRTC provider for real-time sync
    this.provider = new WebrtcProvider(sessionId, this.ydoc, {
      signaling: [process.env.OWL_SIGNALING_URL || 'ws://localhost:4444']
    });

    // Listen for remote changes
    this.ydoc.on('update', (update: any) => {
      // Apply updates to local files
      this.applyRemoteUpdates(update);
    });
  }

  private async applyRemoteUpdates(update: any) {
    // Apply Y.js updates to VS Code editors
    Y.applyUpdate(this.ydoc!, update);

    // Update open editors with changes
    for (const [filePath, ytext] of this.fileEdits) {
      const uri = vscode.Uri.joinPath(vscode.workspace.workspaceFolders![0].uri, filePath);
      const document = await vscode.workspace.openTextDocument(uri);
      const editor = vscode.window.visibleTextEditors.find(e => e.document === document);
      
      if (editor) {
        const fullRange = new vscode.Range(
          document.positionAt(0),
          document.positionAt(document.getText().length)
        );
        
        await editor.edit(editBuilder => {
          editBuilder.replace(fullRange, ytext.toString());
        });
      }
    }
  }

  disconnect() {
    this.provider?.destroy();
    this.ydoc?.destroy();
    this.ydoc = null;
    this.provider = null;
    this.fileEdits.clear();
  }

  dispose() {
    this.disconnect();
  }
}