const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const os = require('os');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
});

// Track the active streamer socket id
let streamerId = null;

io.on('connection', (socket) => {
  console.log(`[+] Conectado: ${socket.id}`);

  // Send current streamer status to the newcomer
  socket.emit('streamer-status', { active: streamerId !== null, streamerId });

  // --- STREAMER ---
  socket.on('streamer-ready', () => {
    streamerId = socket.id;
    console.log(`[STREAM] Streamer listo: ${socket.id}`);
    socket.broadcast.emit('streamer-available', { streamerId: socket.id });
  });

  // --- VIEWER ---
  socket.on('viewer-join', () => {
    if (!streamerId) {
      socket.emit('no-streamer');
      return;
    }
    console.log(`[VIEW] Viewer ${socket.id} quiere ver al streamer ${streamerId}`);
    // Ask the streamer to create an offer for this viewer
    io.to(streamerId).emit('new-viewer', { viewerId: socket.id });
  });

  // --- WebRTC Signaling ---
  socket.on('offer', ({ viewerId, offer }) => {
    console.log(`[SDP] Offer de ${socket.id} para ${viewerId}`);
    io.to(viewerId).emit('offer', { streamerId: socket.id, offer });
  });

  socket.on('answer', ({ streamerId: targetStreamerId, answer }) => {
    console.log(`[SDP] Answer de ${socket.id} para ${targetStreamerId}`);
    io.to(targetStreamerId).emit('answer', { viewerId: socket.id, answer });
  });

  socket.on('ice-candidate', ({ targetId, candidate }) => {
    io.to(targetId).emit('ice-candidate', { fromId: socket.id, candidate });
  });

  // --- Disconnect ---
  socket.on('disconnect', () => {
    console.log(`[-] Desconectado: ${socket.id}`);
    if (socket.id === streamerId) {
      streamerId = null;
      io.emit('streamer-disconnected');
      console.log('[STREAM] Streamer desconectado');
    }
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, '0.0.0.0', () => {
  const interfaces = os.networkInterfaces();
  const ips = Object.values(interfaces)
    .flat()
    .filter((i) => i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);

  console.log(`\n Servidor de señalización corriendo`);
  console.log(` Local:   http://localhost:${PORT}`);
  ips.forEach((ip) => console.log(` Red:     http://${ip}:${PORT}`));
  console.log('\n Comparte la URL de red con otros dispositivos\n');
});
