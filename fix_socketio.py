#!/usr/bin/env python3
"""Fix Socket.IO binding - use Node.js HTTP Server"""

content = '''
/**
 * 火柴人派对乱斗 - 中转服务器入口
 * 架构：端侧权威运算（方案一），服务端零游戏逻辑，仅做消息转发
 *
 * 职责：
 *  1. HTTP 静态文件服务（PC端 / 移动端构建产物）
 *  2. WebSocket 消息中转（Socket.IO）
 *  3. 房间元数据管理（创建/加入/退出/销毁）
 *  4. 健康检查、跨域、日志
 */
import { Elysia } from 'elysia';
import { Server as IoServer, Socket } from 'socket.io';
import { createServer } from 'http';
import { existsSync } from 'fs';
import { mkdir, readFile } from 'fs/promises';
import { join, extname, normalize } from 'path';
import { fileURLToPath } from 'url';
import { SERVER_CONFIG } from './config.ts';
import { roomStore } from './rooms.ts';
import type {
  ClientToServerMessage,
  ServerToClientMessage,
} from '../../shared/types';
import { GAME_CONFIG } from '../../shared/types';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const STATIC_ROOT = join(__dirname, '..', 'public');

// ---------- Elysia HTTP 服务 ----------

const app = new Elysia();

app.get('/health', () => ({ status: 'ok', stats: roomStore.getStats(), timestamp: Date.now() }));

app.get('/status', () => {
  const s = roomStore.getStats();
  return new Response(
    `<!doctype html><meta charset=utf-8><title>Server Status</title>
     <style>
       body{font-family:system-ui,sans-serif;background:#0f0f14;color:#e8e8ef;padding:40px;line-height:1.6}
       h1{color:#FFD23F;margin:0 0 12px}
       .card{background:#1a1a24;border:1px solid #2a2a38;border-radius:12px;padding:24px;max-width:520px}
       .stat{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px dashed #2a2a38}
       .stat:last-child{border:0}
       .val{color:#3DDC84;font-weight:600}
     </style>
     <div class=card>
       <h1>火柴人派对乱斗 · 服务器状态</h1>
       <div class=stat><span>房间数</span><span class=val>${s.rooms}</span></div>
       <div class=stat><span>在线玩家</span><span class=val>${s.onlinePlayers}</span></div>
       <div class=stat><span>活跃连接</span><span class=val>${s.bindings}</span></div>
       <div class=stat><span>运行时长</span><span class=val>${Math.floor(s.uptime)}s</span></div>
     </div>`,
    { headers: { 'content-type': 'text/html; charset=utf-8' } },
  );
});

// 静态文件：/pc/* -> public/pc, /m/* -> public/mobile
app.get('/*', async ({ request, set }) => {
  const url = new URL(request.url);
  const pathname = decodeURIComponent(url.pathname);

  if (pathname === '/' || pathname === '') {
    set.headers['Location'] = '/pc/';
    set.status = 302;
    return 'Redirecting to /pc/';
  }

  let sub: 'pc' | 'mobile';
  let rest: string;
  if (pathname.startsWith('/pc')) {
    sub = 'pc';
    rest = pathname.slice('/pc'.length);
  } else if (pathname.startsWith('/m')) {
    sub = 'mobile';
    rest = pathname.slice('/m'.length);
  } else {
    set.status = 404;
    return 'Not Found';
  }

  const fsPath = normalize(join(STATIC_ROOT, sub, (rest === '/' || rest === '' || !rest) ? 'index.html' : rest));
  // 防目录穿越
  const safeBase = normalize(join(STATIC_ROOT, sub));
  if (!fsPath.startsWith(safeBase)) {
    set.status = 403;
    return 'Forbidden';
  }

  if (!existsSync(fsPath)) {
    const fallback = join(safeBase, 'index.html');
    if (existsSync(fallback)) {
      const data = await readFile(fallback);
      set.headers['content-type'] = 'text/html; charset=utf-8';
      return data;
    }
    set.status = 404;
    return 'Not Found';
  }

  const data = await readFile(fsPath);
  const ext = extname(fsPath).toLowerCase();
  const mime: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.map': 'application/json',
  };
  set.headers['content-type'] = mime[ext] ?? 'application/octet-stream';
  if (ext !== '.html') set.headers['cache-control'] = 'public, max-age=31536000, immutable';
  return data;
});

// ---------- Node.js HTTP Server + Socket.IO ----------
// Socket.IO 需要 Node.js 兼容的 HTTP Server

const httpServer = createServer(app.fetch as any);

const io = new IoServer(httpServer, {
  path: '/socket.io/',
  cors: {
    origin: SERVER_CONFIG.allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingInterval: SERVER_CONFIG.pingInterval,
  pingTimeout: SERVER_CONFIG.pingTimeout,
  maxHttpBufferSize: 1e6,
});

httpServer.listen(SERVER_CONFIG.port, '0.0.0.0', () => {
  console.log(`
╔══════════════════════════════════════════════╗
║   火柴人派对乱斗 · 中转服务器已启动           ║
╠══════════════════════════════════════════════╣
║  HTTP:  http://localhost:${SERVER_CONFIG.port}
║  WS:    ws://localhost:${SERVER_CONFIG.port}/socket.io/
║  状态:  http://localhost:${SERVER_CONFIG.port}/status
║  健康:  http://localhost:${SERVER_CONFIG.port}/health
╚══════════════════════════════════════════════╝
  `);
});

// ---------- 消息中转 ----------

const CLIENT_EVENTS = new Set<ClientToServerMessage['type']>([
  'create_room', 'join_room', 'leave_room', 'player_ready', 'select_color',
  'start_game', 'kick_player', 'player_input', 'pause_game', 'restart_game', 'back_to_room',
]);

const HOST_BROADCAST_EVENTS = new Set<ServerToClientMessage['type']>([
  'game_state', 'kill_event', 'game_over', 'game_paused',
]);

io.on('connection', (socket: Socket) => {
  console.log(`[WS] 连接: ${socket.id}`);

  // 统一通过 'message' 事件收发（前端 socket.emit('message', payload)）
  socket.on('message', (msg: any) => {
    if (!msg || typeof msg.type !== 'string') return;

    // 1) 客户端 -> 服务端 的房间管理消息
    if (CLIENT_EVENTS.has(msg.type as ClientToServerMessage['type'])) {
      handleClientMessage(socket, msg as ClientToServerMessage);
      return;
    }

    // 2) 房主端 -> 全员 的状态广播消息
    if (HOST_BROADCAST_EVENTS.has(msg.type as ServerToClientMessage['type'])) {
      const binding = roomStore.getBinding(socket.id);
      if (!binding || !binding.isHost) return;
      io.to(binding.roomCode).emit('message', msg as ServerToClientMessage);
      return;
    }
  });

  socket.on('disconnect', (reason: string) => {
    console.log(`[WS] 断开: ${socket.id} (${reason})`);
    handleDisconnect(socket);
  });
});

function send(socket: Socket, msg: ServerToClientMessage) {
  socket.emit('message', msg);
}

function broadcastRoom(roomCode: string) {
  const room = roomStore.getRoom(roomCode);
  if (!room) return;
  io.to(roomCode).emit('message', { type: 'room_update', room } satisfies ServerToClientMessage);
}

function handleClientMessage(socket: Socket, msg: ClientToServerMessage) {
  switch (msg.type) {
    case 'create_room': {
      const { room, playerId } = roomStore.createRoom(msg.nickname, msg.maxPlayers);
      roomStore.bind(socket.id, room.roomCode, playerId, true);
      socket.join(room.roomCode);
      send(socket, { type: 'room_created', roomCode: room.roomCode, playerId });
      send(socket, { type: 'room_update', room });
      console.log(`[房间] 创建 ${room.roomCode} 房主=${playerId}`);
      break;
    }
    case 'join_room': {
      const result = roomStore.joinRoom(msg.roomCode, msg.nickname);
      if ('error' in result) {
        send(socket, { type: 'join_failed', reason: result.error });
        return;
      }
      const { room, playerId } = result;
      roomStore.bind(socket.id, room.roomCode, playerId, false);
      socket.join(room.roomCode);
      send(socket, { type: 'join_success', roomCode: room.roomCode, playerId, room });
      broadcastRoom(room.roomCode);
      console.log(`[房间] ${playerId} 加入 ${room.roomCode}`);
      break;
    }
    case 'leave_room': {
      const binding = roomStore.getBinding(socket.id);
      if (!binding) return;
      const { room, empty } = roomStore.leaveRoom(binding.roomCode, binding.playerId);
      socket.leave(binding.roomCode);
      roomStore.unbind(socket.id);
      if (empty) {
        io.to(binding.roomCode).emit('message', { type: 'host_disconnected' } satisfies ServerToClientMessage);
      } else if (room) {
        broadcastRoom(room.roomCode);
      }
      break;
    }
    case 'player_ready': {
      const binding = roomStore.getBinding(socket.id);
      if (!binding) return;
      const room = roomStore.setReady(binding.roomCode, binding.playerId, msg.ready);
      if (room) broadcastRoom(room.roomCode);
      break;
    }
    case 'select_color': {
      const binding = roomStore.getBinding(socket.id);
      if (!binding) return;
      const room = roomStore.setColor(binding.roomCode, binding.playerId, msg.color);
      if (room) broadcastRoom(room.roomCode);
      break;
    }
    case 'kick_player': {
      const binding = roomStore.getBinding(socket.id);
      if (!binding || !binding.isHost) return;
      const room = roomStore.kickPlayer(binding.roomCode, binding.playerId, msg.playerId);
      if (room) broadcastRoom(room.roomCode);
      break;
    }
    case 'start_game': {
      const binding = roomStore.getBinding(socket.id);
      if (!binding || !binding.isHost) return;
      const room = roomStore.getRoom(binding.roomCode);
      if (!room) return;
      const online = room.players.filter((p) => p.online);
      if (online.length < GAME_CONFIG.minPlayers) {
        send(socket, { type: 'error', message: `至少需要 ${GAME_CONFIG.minPlayers} 人才能开局` });
        return;
      }
      if (!online.every((p) => p.ready)) {
        send(socket, { type: 'error', message: '还有玩家未准备' });
        return;
      }
      roomStore.setPhase(binding.roomCode, 'playing');
      const mapSeed = (Math.random() * 1e9) | 0;
      const playerIds = online.map((p) => p.id);
      io.to(binding.roomCode).emit('message', {
        type: 'game_started',
        mapSeed,
        playerIds,
      } satisfies ServerToClientMessage);
      broadcastRoom(binding.roomCode);
      console.log(`[游戏] ${binding.roomCode} 开局 seed=${mapSeed}`);
      break;
    }
    case 'restart_game': {
      const binding = roomStore.getBinding(socket.id);
      if (!binding || !binding.isHost) return;
      roomStore.resetForRestart(binding.roomCode);
      broadcastRoom(binding.roomCode);
      break;
    }
    case 'back_to_room': {
      const binding = roomStore.getBinding(socket.id);
      if (!binding || !binding.isHost) return;
      roomStore.setPhase(binding.roomCode, 'waiting');
      broadcastRoom(binding.roomCode);
      break;
    }
    case 'player_input': {
      // 转发给房主端：房主端监听 'player_input' 事件
      // 等待阶段也转发（用于房间预览试玩）
      const binding = roomStore.getBinding(socket.id);
      if (!binding) return;
      const room = roomStore.getRoom(binding.roomCode);
      if (!room) return;
      io.to(binding.roomCode).emit('player_input', {
        playerId: binding.playerId,
        input: msg.input,
      });
      break;
    }
    case 'pause_game': {
      const binding = roomStore.getBinding(socket.id);
      if (!binding || !binding.isHost) return;
      io.to(binding.roomCode).emit('message', {
        type: 'game_paused',
        paused: msg.paused,
      } satisfies ServerToClientMessage);
      break;
    }
  }
}

function handleDisconnect(socket: Socket) {
  const binding = roomStore.unbind(socket.id);
  if (!binding) return;
  const { room, empty } = roomStore.markOffline(binding.roomCode, binding.playerId);
  if (empty) {
    io.to(binding.roomCode).emit('message', { type: 'host_disconnected' } satisfies ServerToClientMessage);
    console.log(`[房间] ${binding.roomCode} 已销毁（房主断开）`);
  } else if (room) {
    broadcastRoom(room.roomCode);
  }
}

// 定时清理空房间
setInterval(() => roomStore.cleanupEmptyRooms(), 60_000);

// 优雅退出
const shutdown = (sig: string) => {
  console.log(`\\n[服务器] 收到 ${sig}，正在关闭...`);
  io.close();
  httpServer.close();
  process.exit(0);
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// 确保静态目录存在
await mkdir(join(STATIC_ROOT, 'pc'), { recursive: true });
await mkdir(join(STATIC_ROOT, 'mobile'), { recursive: true });
'''

with open('/opt/stick-fight-party/server/src/index.ts', 'w') as f:
    f.write(content)

print('Socket.IO fixed - using Node.js HTTP Server')