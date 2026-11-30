function emitEntryEvent(req, event, entryId, ioOverride) {
  const io = ioOverride || req.app?.get('io');
  if (!io) return;

  const userId = String(req.user.id);
  const room = `user:${userId}`;
  const socketId = typeof req.get === 'function' ? req.get('X-Diary-Socket-Id') : null;
  const sourceSocket = socketId && io.sockets.sockets.get(socketId);
  const recipients = sourceSocket?.data.userId === userId
    ? io.to(room).except(socketId)
    : io.to(room);

  recipients.emit(event, { entryId });
}

module.exports = emitEntryEvent;
