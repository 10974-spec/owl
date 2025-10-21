import * as vscode from 'vscode';
import { io, Socket } from 'socket.io-client';
import { Session, Member, PermissionLevel, RecordingEvent } from '../../../shared/types';

export class SessionManager implements vscode.Disposable {
  private socket: Socket | null = null;
  private currentSession: Session | null = null;
  private memberId: string | null = null;

  constructor(private context: vscode.ExtensionContext) {}

  async startSession(): Promise<void> {
    try {
      const workspacePath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
      if (!workspacePath) {
        vscode.window.showErrorMessage('Please open a workspace first');
        return;
      }

      // Connect to backend
      this.socket = io(process.env.OWL_SERVER_URL || 'http://localhost:3000');
      this.setupSocketListeners();

      // Create session
      const response = await fetch(`${process.env.OWL_SERVER_URL || 'http://localhost:3000'}/api/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostId: this.generateId(),
          workspacePath,
          permissions: {
            default: 'view',
            allowedCommands: ['npm', 'yarn', 'node', 'python', 'python3']
          }
        })
      });

      const session = await response.json();
      this.currentSession = session;
      this.memberId = session.hostId;

      vscode.window.showInformationMessage(`Session started! Code: ${session.sessionCode}`);
    } catch (error) {
      vscode.window.showErrorMessage('Failed to start session: ' + error);
    }
  }

  async joinSession(): Promise<void> {
    const sessionCode = await vscode.window.showInputBox({
      prompt: 'Enter session code',
      placeHolder: 'ABCDEF'
    });

    if (!sessionCode) return;

    const memberName = await vscode.window.showInputBox({
      prompt: 'Enter your name',
      placeHolder: 'Guest Developer'
    });

    if (!memberName) return;

    try {
      this.socket = io(process.env.OWL_SERVER_URL || 'http://localhost:3000');
      this.setupSocketListeners();

      this.socket.emit('join-session', { sessionCode, memberName });

      // Wait for session-joined event
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Join timeout')), 10000);
        
        this.socket!.once('session-joined', (data: any) => {
          clearTimeout(timeout);
          this.currentSession = data;
          this.memberId = data.memberId;
          resolve();
        });

        this.socket!.once('error', (error: any) => {
          clearTimeout(timeout);
          reject(error);
        });
      });

      // Open workspace in new window
      const workspaceUri = vscode.Uri.file(this.currentSession!.workspacePath);
      await vscode.commands.executeCommand('vscode.openFolder', workspaceUri, { forceNewWindow: true });

      vscode.window.showInformationMessage(`Joined session as ${memberName}`);
    } catch (error) {
      vscode.window.showErrorMessage('Failed to join session: ' + error);
    }
  }

  async stopSession(): Promise<void> {
    if (this.currentSession) {
      await fetch(`${process.env.OWL_SERVER_URL || 'http://localhost:3000'}/api/sessions/${this.currentSession.id}`, {
        method: 'DELETE'
      });
    }

    this.socket?.disconnect();
    this.socket = null;
    this.currentSession = null;
    this.memberId = null;
  }

  private setupSocketListeners() {
    if (!this.socket) return;

    this.socket.on('file-edit', (edit: any) => {
      // Handle incoming file edits
      vscode.commands.executeCommand('owl.applyEdit', edit);
    });

    this.socket.on('cursor-update', (data: any) => {
      // Handle cursor updates from other members
      vscode.commands.executeCommand('owl.updateCursor', data);
    });

    this.socket.on('terminal-command', (data: any) => {
      // Handle terminal commands from guests
      vscode.commands.executeCommand('owl.executeCommand', data);
    });

    this.socket.on('member-joined', (data: any) => {
      vscode.window.showInformationMessage(`${data.memberName} joined the session`);
    });

    this.socket.on('member-left', (data: any) => {
      vscode.window.showInformationMessage('A member left the session');
    });
  }

  sendFileEdit(edit: any) {
    this.socket?.emit('file-edit', edit);
  }

  sendCursorUpdate(cursor: any) {
    this.socket?.emit('cursor-update', cursor);
  }

  sendTerminalCommand(command: string) {
    this.socket?.emit('terminal-command', command);
  }

  sendTerminalOutput(output: string) {
    this.socket?.emit('terminal-output', output);
  }

  updatePermissions(memberId: string, permission: PermissionLevel) {
    this.socket?.emit('permission-change', { memberId, permission });
  }

  private generateId(): string {
    return Math.random().toString(36).substr(2, 9);
  }

  dispose() {
    this.stopSession();
  }
}