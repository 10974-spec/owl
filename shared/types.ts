export interface Session {
  id: string;
  hostId: string;
  workspacePath: string;
  permissions: Permissions;
  members: Member[];
  createdAt: Date;
  isActive: boolean;
}

export interface Member {
  id: string;
  name: string;
  role: 'host' | 'guest';
  permissions: PermissionLevel;
  cursor?: CursorPosition;
}

export interface CursorPosition {
  filePath: string;
  line: number;
  column: number;
  selection?: {
    start: { line: number; column: number };
    end: { line: number; column: number };
  };
}

export type PermissionLevel = 'view' | 'edit' | 'execute';

export interface Permissions {
  default: PermissionLevel;
  allowedCommands: string[];
  restrictedFiles: string[];
}

export interface FileEdit {
  type: 'insert' | 'delete' | 'update';
  filePath: string;
  position: number;
  text?: string;
  deleteCount?: number;
  timestamp: number;
  author: string;
}

export interface TerminalCommand {
  command: string;
  output: string;
  timestamp: number;
  executedBy: string;
}

export interface SessionRecording {
  sessionId: string;
  startTime: number;
  endTime: number;
  events: RecordingEvent[];
}

export type RecordingEvent = FileEdit | TerminalCommand | PermissionChange | MemberJoinLeave;

export interface PermissionChange {
  type: 'permission_change';
  memberId: string;
  newPermission: PermissionLevel;
  timestamp: number;
}

export interface MemberJoinLeave {
  type: 'member_join' | 'member_leave';
  member: Member;
  timestamp: number;
}