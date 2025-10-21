import * as vscode from 'vscode';
import { SessionManager } from './session-manager';
import { Recorder } from './recorder';
import { TerminalCommand } from '../../../shared/types';

export class TerminalProxy implements vscode.Disposable {
  private terminal: vscode.Terminal | null = null;
  private outputBuffer: string = '';

  constructor(
    private sessionManager: SessionManager,
    private recorder: Recorder
  ) {
    this.setupTerminal();
  }

  private setupTerminal() {
    this.terminal = vscode.window.createTerminal('OWL Collaboration');
    this.terminal.show();

    // Capture terminal output
    const writeEmitter = new vscode.EventEmitter<string>();
    const pty: vscode.Pseudoterminal = {
      onDidWrite: writeEmitter.event,
      open: () => writeEmitter.fire('OWL Terminal Ready\r\n'),
      handleInput: (data: string) => this.handleTerminalInput(data)
    };

    this.terminal = vscode.window.createTerminal({ name: 'OWL', pty });
    this.terminal.show();
  }

  private handleTerminalInput(data: string) {
    if (data === '\r') { // Enter key
      this.executeCommand(this.outputBuffer);
      this.outputBuffer = '';
    } else if (data === '\x7f') { // Backspace
      this.outputBuffer = this.outputBuffer.slice(0, -1);
    } else {
      this.outputBuffer += data;
    }
  }

  private async executeCommand(command: string) {
    const terminalCommand: TerminalCommand = {
      command,
      output: '',
      timestamp: Date.now(),
      executedBy: 'local'
    };

    // Record command
    this.recorder.recordEvent(terminalCommand);

    // Send to host if guest, or execute locally if host
    this.sessionManager.sendTerminalCommand(command);

    // Execute locally and capture output
    try {
      // This is a simplified version - in production, you'd use child_process
      const output = await this.executeLocalCommand(command);
      this.sessionManager.sendTerminalOutput(output);
      
      terminalCommand.output = output;
      this.recorder.recordEvent(terminalCommand);
    } catch (error) {
      const errorOutput = `Error: ${error}`;
      this.sessionManager.sendTerminalOutput(errorOutput);
      
      terminalCommand.output = errorOutput;
      this.recorder.recordEvent(terminalCommand);
    }
  }

  private executeLocalCommand(command: string): Promise<string> {
    return new Promise((resolve) => {
      // Simplified implementation
      // In production, use child_process.exec or similar
      resolve(`Executed: ${command}\n`);
    });
  }

  handleRemoteCommand(command: string) {
    if (this.terminal) {
      // Execute remote command in local terminal
      this.terminal.sendText(command);
    }
  }

  handleRemoteOutput(output: string) {
    // Display remote output in terminal
    const writeEmitter = new vscode.EventEmitter<string>();
    writeEmitter.fire(output);
  }

  dispose() {
    this.terminal?.dispose();
  }
}