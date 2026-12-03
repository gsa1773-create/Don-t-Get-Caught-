import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_PHOTOS_PER_ROUND = 20;
const MIN_DURATION_SEC = 10;
const MAX_DURATION_SEC = 180;
const DEFAULT_DURATION_SEC = 30;

// 다중 반 동시 접속 대비 유휴 방 자동 정리 설정 (30분 무활동 시 자동 삭제)
const ROOM_IDLE_TTL_MS = 30 * 60 * 1000;
const ROOM_SWEEP_INTERVAL_MS = 5 * 60 * 1000;
// 마스터 수신 ACK가 지연/누락될 경우에도 서버 RAM을 보호하기 위한 안전 해제 시간 (15초)
const PHOTO_ACK_FALLBACK_MS = 15 * 1000;

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  // 20장 x 1024px JPEG(0.8) 일괄 전송을 안전하게 수용하기 위한 버퍼 크기 (35MB)
  maxHttpBufferSize: 35 * 1024 * 1024,
  pingTimeout: 60000,
  pingInterval: 25000,
});

// RAM 전용 세션 저장소 (영구 DB 미사용)
const rooms = new Map();

function generateRoomId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let id = '';
  do {
    id = '';
    for (let i = 0; i < 4; i += 1) {
      id += chars.charAt(Math.floor(Math.random() * chars.length));
    }
  } while (rooms.has(id));
  return id;
}

function getLocalNetworkIps() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(interfaces)) {
    const entries = interfaces[name] || [];
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        ips.push(entry.address);
      }
    }
  }
  return ips;
}

function touchRoom(room) {
  if (room) {
    room.lastActivityAt = Date.now();
  }
}

function clearTimers(room) {
  if (!room) return;
  if (room.countdownInterval) {
    clearInterval(room.countdownInterval);
    room.countdownInterval = null;
  }
  if (room.roundInterval) {
    clearInterval(room.roundInterval);
    room.roundInterval = null;
  }
  if (room.uploadFallbackTimeout) {
    clearTimeout(room.uploadFallbackTimeout);
    room.uploadFallbackTimeout = null;
  }
  if (room.photoAckCleanupTimeout) {
    clearTimeout(room.photoAckCleanupTimeout);
    room.photoAckCleanupTimeout = null;
  }
}

/**
 * 서버 메모리(RAM)에 임시 보관된 사진 배열 데이터를 즉시 완전 해제 (GC 유도)
 * @param {object} room
 * @param {boolean} resetCount - 새 라운드/종료 시에는 true, ACK 수신 후 이미지 바이트만 해제할 때는 false
 */
function clearRoomPhotos(room, resetCount = true) {
  if (!room) return;
  if (room.photoAckCleanupTimeout) {
    clearTimeout(room.photoAckCleanupTimeout);
    room.photoAckCleanupTimeout = null;
  }
  if (Array.isArray(room.photos)) {
    for (let i = 0; i < room.photos.length; i += 1) {
      if (room.photos[i]) {
        room.photos[i].dataUrl = null;
        room.photos[i] = null;
      }
    }
    room.photos.length = 0;
  }
  room.photos = [];
  if (resetCount) {
    room.photoCount = 0;
  }

  if (typeof global.gc === 'function') {
    try {
      global.gc();
    } catch {
      // ignore if --expose-gc is not enabled
    }
  }
}

function destroyRoom(roomId) {
  const room = rooms.get(roomId);
  if (!room) return;
  clearTimers(room);
  clearRoomPhotos(room, true);
  rooms.delete(roomId);
}

// 30분 이상 활동이 없는 유휴/빈 방 자동 정리 스케줄러
const idleRoomSweepInterval = setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of rooms.entries()) {
    const masterAlive =
      room.masterSocketId && io.sockets.sockets.get(room.masterSocketId)?.connected;
    const cameraAlive =
      room.cameraSocketId && io.sockets.sockets.get(room.cameraSocketId)?.connected;
    const idleDuration = now - (room.lastActivityAt || 0);

    if ((!masterAlive && !cameraAlive) || idleDuration >= ROOM_IDLE_TTL_MS) {
      if (masterAlive) {
        io.to(room.masterSocketId).emit('room_expired', {
          message: '장시간 활동이 없어 교실 세션이 자동 정리되었습니다.',
        });
      }
      if (cameraAlive) {
        io.to(room.cameraSocketId).emit('master_disconnected', {
          message: '장시간 활동이 없어 교실 세션이 종료되었습니다.',
        });
      }
      destroyRoom(roomId);
    }
  }
}, ROOM_SWEEP_INTERVAL_MS);
idleRoomSweepInterval.unref?.();

function getPublicRoomState(room) {
  return {
    roomId: room.roomId,
    phase: room.phase,
    roundNumber: room.roundNumber,
    durationSeconds: room.durationSeconds,
    remainingSeconds: room.remainingSeconds,
    countdownValue: room.countdownValue,
    photoCount: room.photoCount,
    maxPhotos: MAX_PHOTOS_PER_ROUND,
    cameraConnected: Boolean(room.cameraSocketId),
    endReason: room.endReason || null,
  };
}

function broadcastState(room) {
  touchRoom(room);
  io.to(room.roomId).emit('room_state', getPublicRoomState(room));
}

function finishRound(room, reason) {
  if (!room || room.phase !== 'playing') return;

  clearTimers(room);
  touchRoom(room);
  room.phase = 'uploading';
  room.endReason = reason;
  broadcastState(room);

  io.to(room.roomId).emit('round_ended', {
    reason,
    roundNumber: room.roundNumber,
    expectedPhotoCount: room.photoCount,
  });

  room.uploadFallbackTimeout = setTimeout(() => {
    if (room.phase === 'uploading') {
      room.phase = 'gallery';
      broadcastState(room);
      io.to(room.masterSocketId).emit('photos_received', {
        roundNumber: room.roundNumber,
        photos: [],
        timedOut: true,
      });
    }
  }, 45000);
}

app.get('/api/health', (_req, res) => {
  const mem = process.memoryUsage();
  let storedPhotosInRam = 0;
  for (const room of rooms.values()) {
    if (Array.isArray(room.photos)) {
      storedPhotosInRam += room.photos.length;
    }
  }
  res.json({
    status: 'ok',
    activeRooms: rooms.size,
    storedPhotosInRam,
    memoryMB: {
      rss: Math.round(mem.rss / 1024 / 1024),
      heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
    },
  });
});

app.get('/api/network-info', (_req, res) => {
  res.json({
    ips: getLocalNetworkIps(),
    port: PORT,
    isProduction: process.env.NODE_ENV === 'production',
  });
});

io.on('connection', (socket) => {
  socket.data.role = null;
  socket.data.roomId = null;

  // 1. 마스터(전자칠판) 등록
  socket.on('register_master', (payload = {}) => {
    const requestedRoomId =
      typeof payload.roomId === 'string' && payload.roomId.trim().length > 0
        ? payload.roomId.trim().toUpperCase()
        : null;

    let room = null;
    if (requestedRoomId && rooms.has(requestedRoomId)) {
      const existing = rooms.get(requestedRoomId);
      if (!existing.masterSocketId || existing.masterSocketId === socket.id) {
        room = existing;
        room.masterSocketId = socket.id;
      }
    }

    if (!room) {
      const roomId = generateRoomId();
      room = {
        roomId,
        masterSocketId: socket.id,
        cameraSocketId: null,
        phase: 'lobby',
        roundNumber: 1,
        durationSeconds: DEFAULT_DURATION_SEC,
        remainingSeconds: DEFAULT_DURATION_SEC,
        countdownValue: 3,
        photoCount: 0,
        photos: [],
        endReason: null,
        lastActivityAt: Date.now(),
        countdownInterval: null,
        roundInterval: null,
        uploadFallbackTimeout: null,
        photoAckCleanupTimeout: null,
      };
      rooms.set(roomId, room);
    }

    touchRoom(room);
    socket.data.role = 'master';
    socket.data.roomId = room.roomId;
    socket.join(room.roomId);

    socket.emit('master_registered', getPublicRoomState(room));
    broadcastState(room);
  });

  // 2. 카메라(스마트폰 1대 전용) 등록
  socket.on('register_camera', (payload = {}) => {
    const roomId =
      typeof payload.roomId === 'string' ? payload.roomId.trim().toUpperCase() : '';

    if (!roomId || !rooms.has(roomId)) {
      socket.emit('camera_rejected', {
        reason: 'ROOM_NOT_FOUND',
        message: '연결할 교실(전자칠판) 방을 찾을 수 없습니다. QR 코드를 다시 스캔해 주세요.',
      });
      return;
    }

    const room = rooms.get(roomId);

    if (room.cameraSocketId && room.cameraSocketId !== socket.id) {
      const existingSocket = io.sockets.sockets.get(room.cameraSocketId);
      if (existingSocket && existingSocket.connected) {
        socket.emit('camera_rejected', {
          reason: 'ALREADY_CONNECTED',
          message: '이미 술래의 스마트폰(1대)이 연결되어 있습니다. 추가 단말기 접속은 차단됩니다.',
        });
        return;
      }
      room.cameraSocketId = null;
    }

    room.cameraSocketId = socket.id;
    touchRoom(room);
    socket.data.role = 'camera';
    socket.data.roomId = room.roomId;
    socket.join(room.roomId);

    socket.emit('camera_accepted', getPublicRoomState(room));
    broadcastState(room);
  });

  // 3. 라운드 시간 설정 (10초 단위 증감)
  socket.on('set_duration', (payload = {}) => {
    if (socket.data.role !== 'master') return;
    const room = rooms.get(socket.data.roomId);
    if (!room) return;
    if (room.phase !== 'lobby' && room.phase !== 'ready') return;

    const nextDuration = Number(payload.durationSeconds);
    if (!Number.isFinite(nextDuration)) return;

    const snapped = Math.round(nextDuration / 10) * 10;
    const clamped = Math.max(MIN_DURATION_SEC, Math.min(MAX_DURATION_SEC, snapped));
    room.durationSeconds = clamped;
    room.remainingSeconds = clamped;
    broadcastState(room);
  });

  // 4. 게임 준비 화면 전환
  socket.on('prepare_game', () => {
    if (socket.data.role !== 'master') return;
    const room = rooms.get(socket.data.roomId);
    if (!room || !room.cameraSocketId) return;

    clearTimers(room);
    clearRoomPhotos(room, true);
    room.phase = 'ready';
    room.remainingSeconds = room.durationSeconds;
    room.endReason = null;

    io.to(room.roomId).emit('clear_client_memory');
    broadcastState(room);
  });

  socket.on('back_to_lobby', () => {
    if (socket.data.role !== 'master') return;
    const room = rooms.get(socket.data.roomId);
    if (!room) return;

    clearTimers(room);
    clearRoomPhotos(room, true);
    room.phase = 'lobby';
    room.remainingSeconds = room.durationSeconds;
    room.endReason = null;

    io.to(room.roomId).emit('clear_client_memory');
    broadcastState(room);
  });

  socket.on('kick_camera', () => {
    if (socket.data.role !== 'master') return;
    const room = rooms.get(socket.data.roomId);
    if (!room || !room.cameraSocketId) return;

    const camSocket = io.sockets.sockets.get(room.cameraSocketId);
    room.cameraSocketId = null;
    if (camSocket) {
      camSocket.emit('camera_kicked', {
        message: '전자칠판에서 술래 스마트폰 연결을 해제했습니다.',
      });
      camSocket.leave(room.roomId);
      camSocket.data.role = null;
      camSocket.data.roomId = null;
    }

    clearTimers(room);
    clearRoomPhotos(room, true);
    room.phase = 'lobby';
    broadcastState(room);
  });

  // 5. 게임 시작 (3초 카운트다운 -> 진행)
  socket.on('start_game', () => {
    if (socket.data.role !== 'master') return;
    const room = rooms.get(socket.data.roomId);
    if (!room || !room.cameraSocketId) return;
    if (room.phase !== 'ready' && room.phase !== 'lobby') return;

    clearTimers(room);
    clearRoomPhotos(room, true);
    io.to(room.roomId).emit('clear_client_memory');

    room.phase = 'countdown';
    room.countdownValue = 3;
    room.remainingSeconds = room.durationSeconds;
    room.photoCount = 0;
    room.endReason = null;

    broadcastState(room);

    room.countdownInterval = setInterval(() => {
      if (!rooms.has(room.roomId)) {
        clearTimers(room);
        return;
      }

      if (room.countdownValue > 1) {
        room.countdownValue -= 1;
        broadcastState(room);
      } else {
        clearInterval(room.countdownInterval);
        room.countdownInterval = null;

        room.phase = 'playing';
        room.countdownValue = 0;
        room.remainingSeconds = room.durationSeconds;
        broadcastState(room);

        room.roundInterval = setInterval(() => {
          if (!rooms.has(room.roomId) || room.phase !== 'playing') {
            clearTimers(room);
            return;
          }

          room.remainingSeconds -= 1;
          if (room.remainingSeconds <= 0) {
            room.remainingSeconds = 0;
            finishRound(room, 'timeout');
          } else {
            broadcastState(room);
          }
        }, 1000);
      }
    }, 1000);
  });

  // 6. 모바일 촬영 카운트 동기화
  socket.on('photo_captured', (payload = {}) => {
    if (socket.data.role !== 'camera') return;
    const room = rooms.get(socket.data.roomId);
    if (!room || room.phase !== 'playing') return;

    touchRoom(room);
    const reportedCount = Number(payload.count);
    room.photoCount = Number.isFinite(reportedCount)
      ? Math.max(room.photoCount, Math.min(MAX_PHOTOS_PER_ROUND, reportedCount))
      : Math.min(MAX_PHOTOS_PER_ROUND, room.photoCount + 1);

    io.to(room.roomId).emit('photo_count_updated', {
      photoCount: room.photoCount,
      maxPhotos: MAX_PHOTOS_PER_ROUND,
    });

    if (room.photoCount >= MAX_PHOTOS_PER_ROUND) {
      finishRound(room, 'limit_reached');
    }
  });

  socket.on('round_limit_reached', () => {
    if (socket.data.role !== 'camera') return;
    const room = rooms.get(socket.data.roomId);
    if (!room || room.phase !== 'playing') return;

    room.photoCount = MAX_PHOTOS_PER_ROUND;
    finishRound(room, 'limit_reached');
  });

  socket.on('force_finish_round', () => {
    if (socket.data.role !== 'master') return;
    const room = rooms.get(socket.data.roomId);
    if (!room || room.phase !== 'playing') return;

    finishRound(room, 'manual_stop');
  });

  // 7. 라운드 종료 후 사진 일괄 업로드 -> 마스터 전달 -> ACK 수신 즉시 서버 RAM 완전 삭제
  socket.on('upload_photos', (payload = {}, ack) => {
    if (socket.data.role !== 'camera') return;
    const room = rooms.get(socket.data.roomId);
    if (!room) return;

    touchRoom(room);

    if (room.uploadFallbackTimeout) {
      clearTimeout(room.uploadFallbackTimeout);
      room.uploadFallbackTimeout = null;
    }

    const incoming = Array.isArray(payload.photos) ? payload.photos : [];
    const safePhotos = incoming
      .slice(0, MAX_PHOTOS_PER_ROUND)
      .map((p, idx) => ({
        id: typeof p.id === 'string' ? p.id : `photo-${Date.now()}-${idx}`,
        index: idx,
        dataUrl: typeof p.dataUrl === 'string' ? p.dataUrl : '',
        width: Number(p.width) || 0,
        height: Number(p.height) || 0,
        capturedAt: Number(p.capturedAt) || Date.now(),
      }))
      .filter((p) => p.dataUrl.startsWith('data:image/'));

    clearRoomPhotos(room, true);
    room.photos = safePhotos;
    room.photoCount = safePhotos.length;

    if (room.masterSocketId) {
      io.to(room.masterSocketId).emit('photos_received', {
        roundNumber: room.roundNumber,
        photos: room.photos,
        timedOut: false,
      });

      // 마스터 ACK가 유실되더라도 15초 후 서버 RAM 이미지 배열을 자동 비워 다중 학급 RAM 보호
      room.photoAckCleanupTimeout = setTimeout(() => {
        clearRoomPhotos(room, false);
      }, PHOTO_ACK_FALLBACK_MS);
    } else {
      // 마스터가 없다면 즉시 비움
      clearRoomPhotos(room, false);
    }

    if (typeof ack === 'function') {
      ack({ ok: true, receivedCount: safePhotos.length });
    }

    room.phase = 'gallery';
    broadcastState(room);
  });

  // 7-1. 마스터(전자칠판)가 사진 수신 완료 직후 전송하는 ACK -> 서버 RAM 사진 데이터 즉시 완전 삭제
  socket.on('photos_received_ack', (_payload = {}, ack) => {
    if (socket.data.role !== 'master') return;
    const room = rooms.get(socket.data.roomId);
    if (!room) return;

    touchRoom(room);
    clearRoomPhotos(room, false);

    if (typeof ack === 'function') {
      ack({ cleared: true });
    }
  });

  // 8. 다음 라운드 진행
  socket.on('next_round', () => {
    if (socket.data.role !== 'master') return;
    const room = rooms.get(socket.data.roomId);
    if (!room) return;

    clearTimers(room);
    clearRoomPhotos(room, true);

    room.roundNumber += 1;
    room.remainingSeconds = room.durationSeconds;
    room.endReason = null;
    room.phase = room.cameraSocketId ? 'ready' : 'lobby';

    io.to(room.roomId).emit('clear_client_memory');
    broadcastState(room);
  });

  // 9. 게임 종료
  socket.on('end_game', () => {
    if (socket.data.role !== 'master') return;
    const room = rooms.get(socket.data.roomId);
    if (!room) return;

    clearTimers(room);
    clearRoomPhotos(room, true);

    room.roundNumber = 1;
    room.remainingSeconds = room.durationSeconds;
    room.endReason = null;
    room.phase = 'lobby';

    io.to(room.roomId).emit('clear_client_memory');
    io.to(room.roomId).emit('game_ended');
    broadcastState(room);
  });

  // 10. 연결 해제 처리
  socket.on('disconnect', () => {
    const roomId = socket.data.roomId;
    if (!roomId || !rooms.has(roomId)) return;

    const room = rooms.get(roomId);
    touchRoom(room);

    if (socket.data.role === 'camera' && room.cameraSocketId === socket.id) {
      room.cameraSocketId = null;

      if (room.phase === 'countdown' || room.phase === 'playing') {
        clearTimers(room);
        room.phase = 'lobby';
        clearRoomPhotos(room, true);
        io.to(room.roomId).emit('camera_disconnected_midgame', {
          message: '술래 스마트폰 연결이 끊어져 대기실로 돌아갑니다.',
        });
      } else if (room.phase === 'uploading') {
        clearTimers(room);
        room.phase = 'gallery';
        if (room.masterSocketId) {
          io.to(room.masterSocketId).emit('photos_received', {
            roundNumber: room.roundNumber,
            photos: [],
            timedOut: true,
          });
        }
      } else if (room.phase === 'ready') {
        room.phase = 'lobby';
      }

      broadcastState(room);
    } else if (socket.data.role === 'master' && room.masterSocketId === socket.id) {
      if (room.cameraSocketId) {
        io.to(room.cameraSocketId).emit('master_disconnected', {
          message: '전자칠판(마스터) 연결이 종료되었습니다.',
        });
      }
      destroyRoom(roomId);
    }
  });
});

const clientDistPath = path.resolve(__dirname, '../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      return next();
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.send(
      '찍히면 안돼! 서버 실행 중 (개발 모드: 클라이언트 Vite 서버 http://localhost:5173 로 접속하세요.)'
    );
  });
}

server.listen(PORT, () => {
  console.log(`[찍히면 안돼!] Server listening on port ${PORT}`);
});
