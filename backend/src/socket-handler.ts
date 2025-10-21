import { Socket } from 'socket.io';
import { sessionManager } from './session-manager';
import { FileEdit, TerminalCommand, CursorPosition } from '../../../shared/types';

export class SocketHandler {
  handleConnection(socket: Socket, io: any) {
    console.log('Client connected:', socket.id);

    socket.on('join-session', async (data: { sessionCode: string; memberName: string }) => {
      try {
        const session = sessionManager.getSessionByCode(data.sessionCode);
        if (!session) {
          socket.emit('error', { message: 'Session not found' });
          return;
        }

        const memberId = sessionManager.addMember(session.id, {
          name: data.memberName,
          role: 'guest',
          permissions: session.permissions.default
        });

        socket.join(session.id);
        socket.data.sessionId = session.id;
        socket.data.memberId = memberId;

        socket.emit('session-joined', {
          sessionId: session.id,
          memberId,
          workspacePath: session.workspacePath,
          permissions: session.permissions.default
        });

        io.to(session.id).emit('member-joined', {
          memberId,
          memberName: data.memberName
        });
      } catch (error) {
        socket.emit('error', { message: 'Failed to join session' });
      }
    });

    socket.on('file-edit', (edit: FileEdit) => {
      const { sessionId } = socket.data;
      if (sessionId) {
        socket.to(sessionId).emit('file-edit', edit);
      }
    });

    socket.on('cursor-update', (cursor: CursorPosition) => {
      const { sessionId, memberId } = socket.data;
      if (sessionId) {
        socket.to(sessionId).emit('cursor-update', { memberId, cursor });
      }
    });

    socket.on('terminal-command', (command: string) => {
      const { sessionId, memberId } = socket.data;
      if (sessionId) {
        // Forward command to host for execution
        io.to(sessionId).emit('terminal-command', { command, memberId });
      }
    });

    socket.on('terminal-output', (output: string) => {
      const { sessionId } = socket.data;
      if (sessionId) {
        socket.to(sessionId).emit('terminal-output', output);
      }
    });

    socket.on('permission-change', (data: { memberId: string; permission: string }) => {
      const { sessionId } = socket.data;
      const session = sessionManager.getSession(sessionId);
      
      if (session && socket.data.memberId === session.hostId) {
        sessionManager.updatePermissions(sessionId, data.memberId, data.permission as any);
        io.to(sessionId).emit('permission-change', data);
      }
    });

    socket.on('disconnect', () => {
      const { sessionId, memberId } = socket.data;
      if (sessionId && memberId) {
        sessionManager.removeMember(sessionId, memberId);
        io.to(sessionId).emit('member-left', { memberId });
      }
    });
  }
}

export const socketHandler = new SocketHandler();