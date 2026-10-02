// Socket.io realtime layer: charger availability + booking live updates.
let io = null;

function initSocket(ioInstance) {
  io = ioInstance;
  io.on('connection', (socket) => {
    socket.on('join:charger', (id) => {
      if (id) socket.join(`charger:${id}`);
    });
    socket.on('join:booking', (id) => {
      if (id) socket.join(`booking:${id}`);
    });
    socket.on('join:host', (hostId) => {
      if (hostId) socket.join(`host:${hostId}`);
    });
    // Host pushes live telemetry / availability; broadcast to room.
    socket.on('charger:availability', (payload) => {
      if (payload && payload.chargerId) {
        io.to(`charger:${payload.chargerId}`).emit('charger:updated', payload);
      }
    });
    socket.on('booking:telemetry', (payload) => {
      if (payload && payload.bookingId) {
        io.to(`booking:${payload.bookingId}`).emit('booking:telemetry', payload);
      }
    });
  });
  return io;
}

function emitChargerUpdated(charger) {
  if (!io) return;
  io.emit('charger:updated', charger);
  io.to(`charger:${charger.id}`).emit('charger:updated', charger);
  if (charger.hostId) io.to(`host:${charger.hostId}`).emit('charger:updated', charger);
}

function emitBookingUpdated(booking) {
  if (!io) return;
  io.emit('booking:updated', booking);
  io.to(`booking:${booking.id}`).emit('booking:updated', booking);
  if (booking.chargerId) io.to(`charger:${booking.chargerId}`).emit('booking:updated', booking);
}

function getIo() { return io; }

module.exports = { initSocket, emitChargerUpdated, emitBookingUpdated, getIo };
