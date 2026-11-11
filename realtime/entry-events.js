function emitEntryEvent(req, event, entryId) {
  const io = req.app.get('io');
  if (!io) return;

  const userId = String(req.user.id);
  const room = `user:${userId}`;
  const socketId = req.get('X-Diary-Socket-Id');
  const sourceSocket = socketId && io.sockets.sockets.get(socketId);
  const recipients = sourceSocket?.data.userId === userId
    ? io.to(room).except(socketId)
    : io.to(room);

  recipients.emit(event, { entryId });
}

module.exports = emitEntryEvent;
