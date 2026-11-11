const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

function createDiarySocket(httpServer, origins) {
  const io = new Server(httpServer, {
    cors: {
      origin: origins,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== 'string' || !token) {
      return next(new Error('Authentication required'));
    }

    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      if (payload.id === undefined || payload.id === null || String(payload.id).trim() === '') {
        return next(new Error('Authentication failed'));
      }
      socket.data.userId = String(payload.id);
      return next();
    } catch (error) {
      return next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    const room = `user:${socket.data.userId}`;
    socket.join(room);

    io.in(room).fetchSockets()
      .then((sessions) => {
        const count = sessions.length;
        socket.emit('session:count', { count });
        socket.to(room).emit('session:connected', { count });
      })
      .catch((error) => {
        console.error('Unable to count diary sessions after connection:', error);
      });

    socket.on('disconnect', () => {
      io.in(room).fetchSockets()
        .then((sessions) => {
          socket.to(room).emit('session:disconnected', { count: sessions.length });
        })
        .catch((error) => {
          console.error('Unable to count diary sessions after disconnection:', error);
        });
    });
  });

  return io;
}

module.exports = createDiarySocket;
