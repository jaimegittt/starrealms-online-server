'use strict';
const http = require('http');
const { WebSocketServer, WebSocket } = require('ws');

const PORT = Number(process.env.PORT || 10000);
const ROOM_TTL_MS = 30 * 60 * 1000;
const rooms = new Map();
const server = http.createServer((req, res) => {
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, service: 'starrealms-room-server' }));
  }
  res.writeHead(404); res.end('Not found');
});
const wss = new WebSocketServer({ server, maxPayload: 1024 });

function send(ws, obj) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
}
function makeCode() {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code;
  do {
    code = '';
    for (let i = 0; i < 6; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  } while (rooms.has(code));
  return code;
}
function closeRoom(code, reason, except) {
  const room = rooms.get(code);
  if (!room) return;
  rooms.delete(code);
  for (const peer of [room.host, room.guest]) {
    if (peer && peer !== except && peer.readyState === WebSocket.OPEN) {
      send(peer, { type: 'peer_left', reason });
      peer.roomCode = null;
      peer.role = null;
    }
  }
}

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (data, isBinary) => {
    if (isBinary) {
      const code = ws.roomCode;
      const room = code && rooms.get(code);
      if (!room || !room.guest || (ws !== room.host && ws !== room.guest)) {
        return send(ws, { type: 'error', message: 'No estás en una sala activa.' });
      }
      if (data.length !== 8) return send(ws, { type: 'error', message: 'Paquete de juego no válido.' });
      const other = ws === room.host ? room.guest : room.host;
      if (other && other.readyState === WebSocket.OPEN) other.send(data, { binary: true });
      return;
    }

    let msg;
    try { msg = JSON.parse(data.toString()); }
    catch { return send(ws, { type: 'error', message: 'Mensaje JSON no válido.' }); }

    if (!msg || typeof msg.type !== 'string') return send(ws, { type: 'error', message: 'Solicitud no válida.' });

    if (msg.type === 'create') {
      if (ws.roomCode) return send(ws, { type: 'error', message: 'Ya estás en una sala.' });
      const code = makeCode();
      rooms.set(code, { host: ws, guest: null, createdAt: Date.now() });
      ws.roomCode = code; ws.role = 'host';
      return send(ws, { type: 'created', code });
    }

    if (msg.type === 'join') {
      const code = String(msg.code || '').trim().toUpperCase();
      if (!/^[2-9A-HJ-NP-Z]{6}$/.test(code)) return send(ws, { type: 'error', message: 'El código debe tener 6 caracteres.' });
      const room = rooms.get(code);
      if (!room) return send(ws, { type: 'error', message: 'La sala no existe o ha caducado.' });
      if (room.guest) return send(ws, { type: 'error', message: 'La sala ya está completa.' });
      if (room.host.readyState !== WebSocket.OPEN) { closeRoom(code, 'El anfitrión se desconectó.'); return send(ws, { type: 'error', message: 'El anfitrión se desconectó.' }); }
      room.guest = ws;
      ws.roomCode = code; ws.role = 'guest';
      send(ws, { type: 'joined', code });
      send(room.host, { type: 'peer_joined', code });
      return;
    }

    if (msg.type === 'leave') {
      const code = ws.roomCode;
      if (code) closeRoom(code, 'Un jugador abandonó la sala.', ws);
      ws.roomCode = null; ws.role = null;
      return send(ws, { type: 'left' });
    }

    send(ws, { type: 'error', message: 'Tipo de mensaje desconocido.' });
  });

  ws.on('close', () => {
    if (ws.roomCode) closeRoom(ws.roomCode, 'Un jugador perdió la conexión.', ws);
  });
  ws.on('error', () => {
    if (ws.roomCode) closeRoom(ws.roomCode, 'Error de conexión.', ws);
  });
});

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.createdAt > ROOM_TTL_MS) closeRoom(code, 'La sala caducó.');
  }
}, 30000);
wss.on('close', () => clearInterval(heartbeat));
server.listen(PORT, '0.0.0.0', () => console.log(`Star Realms room server listening on ${PORT}`));
