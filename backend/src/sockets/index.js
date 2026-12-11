const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const corsOptions = require('../config/cors');
const logger = require('../utils/logger');
const { createConnection } = require('../services/cache');

let io = null;
const handlers = []; // modules (chat, ...) register (io, socket) => void

const registerHandler = (fn) => { handlers.push(fn); };

const init = (httpServer) => {
  io = new Server(httpServer, { cors: { origin: corsOptions.origins, credentials: true } });
  io.adapter(createAdapter(createConnection(), createConnection())); // lets several API instances share rooms

  io.use((socket, next) => {
    try {
      const p = jwt.verify(socket.handshake.auth?.token || '', env.JWT_ACCESS_SECRET);
      socket.user = { id: p.sub, role: p.role };
      next();
    } catch (_) {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.user.id}`);
    handlers.forEach((h) => h(io, socket));
    socket.on('disconnect', () => logger.debug('socket closed', { user: socket.user.id }));
  });
  return io;
};

const getIO = () => { if (!io) throw new Error('Socket.io not initialised'); return io; };
const emitToUser = (userId, event, data) => getIO().to(`user:${userId}`).emit(event, data);
const emitToRoom = (room, event, data) => getIO().to(room).emit(event, data);

module.exports = { init, getIO, registerHandler, emitToUser, emitToRoom };
