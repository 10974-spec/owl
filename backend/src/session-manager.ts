import { v4 as uuidv4 } from 'uuid';
import { Session, Member, Permissions, PermissionLevel } from '../../../shared/types';

export class SessionManager {
  private sessions: Map<string, Session> = new Map();
  private sessionCodeMap: Map<string, string> = new Map(); // code -> sessionId

  createSession(hostId: string, workspacePath: string, permissions?: Partial<Permissions>): Session {
    const sessionId = uuidv4();
    const sessionCode = this.generateSessionCode();
    
    const session: Session = {
      id: sessionId,
      hostId,
      workspacePath,
      permissions: {
        default: 'view',
        allowedCommands: ['npm', 'yarn', 'node', 'python', 'python3', 'git'],
        restrictedFiles: ['.env', 'node_modules/**', '.git/**'],
        ...permissions
      },
      members: [{
        id: hostId,
        name: 'Host',
        role: 'host',
        permissions: 'execute'
      }],
      createdAt: new Date(),
      isActive: true
    };

    this.sessions.set(sessionId, session);
    this.sessionCodeMap.set(sessionCode, sessionId);
    
    // Auto-cleanup after 24 hours
    setTimeout(() => {
      this.endSession(sessionId);
    }, 24 * 60 * 60 * 1000);

    return { ...session, sessionCode };
  }

  getSession(sessionId: string): Session | undefined {
    return this.sessions.get(sessionId);
  }

  getSessionByCode(sessionCode: string): Session | undefined {
    const sessionId = this.sessionCodeMap.get(sessionCode);
    return sessionId ? this.sessions.get(sessionId) : undefined;
  }

  addMember(sessionId: string, member: Omit<Member, 'id'>): string {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error('Session not found');

    const memberId = uuidv4();
    const newMember: Member = {
      ...member,
      id: memberId,
      permissions: session.permissions.default
    };

    session.members.push(newMember);
    return memberId;
  }

  removeMember(sessionId: string, memberId: string) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.members = session.members.filter(m => m.id !== memberId);
    }
  }

  updatePermissions(sessionId: string, memberId: string, permissions: PermissionLevel) {
    const session = this.sessions.get(sessionId);
    if (session) {
      const member = session.members.find(m => m.id === memberId);
      if (member) {
        member.permissions = permissions;
      }
    }
  }

  endSession(sessionId: string) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.isActive = false;
      this.sessions.delete(sessionId);
      
      // Clean up session code
      for (const [code, id] of this.sessionCodeMap.entries()) {
        if (id === sessionId) {
          this.sessionCodeMap.delete(code);
          break;
        }
      }
    }
  }

  private generateSessionCode(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }
}

export const sessionManager = new SessionManager();