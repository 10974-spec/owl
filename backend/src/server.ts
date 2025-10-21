import express from 'express';
import http from 'http';
import { Server as SocketServer } from 'socket.io';
import { sessionManager } from './session-manager';
import { socketHandler } from './socket-handler';
import { config } from 'dotenv';

config();

const app = express();
const server = http.createServer(app);
const io = new SocketServer(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(express.json());

// Routes
app.post('/api/sessions', (req, res) => {
  const { hostId, workspacePath, permissions } = req.body;
  const session = sessionManager.createSession(hostId, workspacePath, permissions);
  res.json(session);
});

app.get('/api/sessions/:sessionId', (req, res) => {
  const session = sessionManager.getSession(req.params.sessionId);
  if (!session) {
    return res.status(404).json({ error: 'Session not found' });
  }
  res.json(session);
});

app.delete('/api/sessions/:sessionId', (req, res) => {
  sessionManager.endSession(req.params.sessionId);
  res.json({ success: true });
});

// Socket.IO handling
io.on('connection', (socket) => {
  socketHandler.handleConnection(socket, io);
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`OWL Collaboration Server running on port ${PORT}`);
});