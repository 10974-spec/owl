import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { RecordingEvent, SessionRecording } from '../../../shared/types';

export class Recorder implements vscode.Disposable {
  private currentRecording: SessionRecording | null = null;
  private eventBuffer: RecordingEvent[] = [];
  private flushInterval: NodeJS.Timeout | null = null;

  constructor(private context: vscode.ExtensionContext) {}

  startRecording(sessionId: string) {
    this.currentRecording = {
      sessionId,
      startTime: Date.now(),
      endTime: 0,
      events: []
    };

    // Flush events to disk every 2 seconds
    this.flushInterval = setInterval(() => this.flushEvents(), 2000);
  }

  stopRecording() {
    if (this.currentRecording) {
      this.currentRecording.endTime = Date.now();
      this.flushEvents(); // Final flush
      this.saveRecording();
    }

    if (this.flushInterval) {
      clearInterval(this.flushInterval);
      this.flushInterval = null;
    }

    this.currentRecording = null;
    this.eventBuffer = [];
  }

  recordEvent(event: RecordingEvent) {
    if (!this.currentRecording) return;

    this.eventBuffer.push(event);

    // Immediate flush for important events
    if (this.isImportantEvent(event)) {
      this.flushEvents();
    }
  }

  private isImportantEvent(event: RecordingEvent): boolean {
    return event.type === 'permission_change' || 
           event.type === 'member_join' || 
           event.type === 'member_leave';
  }

  private flushEvents() {
    if (!this.currentRecording || this.eventBuffer.length === 0) return;

    this.currentRecording.events.push(...this.eventBuffer);
    this.eventBuffer = [];

    // Auto-save every 30 events
    if (this.currentRecording.events.length >= 30) {
      this.saveRecording();
    }
  }

  private saveRecording() {
    if (!this.currentRecording) return;

    const recordingsPath = path.join(this.context.globalStorageUri.fsPath, 'recordings');
    if (!fs.existsSync(recordingsPath)) {
      fs.mkdirSync(recordingsPath, { recursive: true });
    }

    const filename = `recording-${this.currentRecording.sessionId}-${Date.now()}.json`;
    const filepath = path.join(recordingsPath, filename);

    fs.writeFileSync(filepath, JSON.stringify(this.currentRecording, null, 2));
  }

  getRecordings(): SessionRecording[] {
    const recordingsPath = path.join(this.context.globalStorageUri.fsPath, 'recordings');
    if (!fs.existsSync(recordingsPath)) return [];

    const recordings: SessionRecording[] = [];
    const files = fs.readdirSync(recordingsPath);

    for (const file of files) {
      if (file.endsWith('.json')) {
        try {
          const content = fs.readFileSync(path.join(recordingsPath, file), 'utf8');
          recordings.push(JSON.parse(content));
        } catch (error) {
          console.error('Error reading recording:', error);
        }
      }
    }

    return recordings;
  }

  dispose() {
    this.stopRecording();
  }
}