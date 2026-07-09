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
import {
  rateLimiter,
  ipBlacklist,
  connectionLimiter,
  validateMessage,
  getClientIP,
  checkRoomLimit,
  safeMessageHandler,
  SECURITY_CONFIG,
} from './security.ts';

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
// 适配器：将 Node.js HTTP Request 转换为 Fetch API Request，调用 Elysia fetch

const httpServer = createServer(async (req, res) => {
  try {
    // 构建 Fetch API Request
    const url = `http://${req.headers.host || 'localhost'}${req.url}`;
    const method = req.method || 'GET';
    
    // 读取请求体（如果有）
    let body: BodyInit | null = null;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk);
      body = Buffer.concat(chunks);
    }

    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (value) headers.set(key, Array.isArray(value) ? value.join(',') : value);
    }

    const fetchRequest = new Request(url, { method, headers, body });
    
    // 调用 Elysia fetch handler
    const fetchResponse = await app.fetch(fetchRequest);
    
    // 写回 Node.js Response
    res.statusCode = fetchResponse.status;
    fetchResponse.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });
    
    if (fetchResponse.body) {
      const arrayBuffer = await fetchResponse.arrayBuffer();
      res.end(Buffer.from(arrayBuffer));
    } else {
      res.end();
    }
  } catch (err) {
    console.error('[HTTP] 处理请求错误:', err);
    res.statusCode = 500;
    res.end('Internal Server Error');
  }
});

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
  'create_room', 'join_room', 'leave_room', 'player_ready', 'select_color', 'select_skin', 'set_nickname',
  'start_game', 'kick_player', 'player_input', 'pause_game', 'restart_game', 'back_to_room',
  'local_player_leave', // 新增：本地玩家退出
]);

const HOST_BROADCAST_EVENTS = new Set<ServerToClientMessage['type']>([
  'game_state', 'kill_event', 'game_over', 'game_paused',
]);

io.on('connection', (socket: Socket) => {
  const clientIP = getClientIP(socket);
  console.log(`[WS] 连接: ${socket.id} 来自IP: ${clientIP}`);

  // ========== 安全检查：IP黑名单 ==========
  if (ipBlacklist.isBlocked(clientIP)) {
    console.warn(`[安全] 拒绝黑名单IP连接: ${clientIP}`);
    socket.emit('message', { type: 'error', message: '您的IP已被暂时封禁' });
    socket.disconnect(true);
    return;
  }

  // ========== 安全检查：连接数限制 ==========
  if (!connectionLimiter.addConnection(clientIP)) {
    console.warn(`[安全] 拒绝超出连接数限制的IP: ${clientIP}`);
    socket.emit('message', { type: 'error', message: '连接数超出限制，请稍后再试' });
    socket.disconnect(true);
    return;
  }

  // ========== 全局异常捕获：WebSocket连接错误处理 ==========
  socket.on('error', (err: Error) => {
    console.error(`[安全] Socket错误 ${socket.id}:`, err.message);
    connectionLimiter.removeConnection(clientIP);
  });

  // 统一通过 'message' 事件收发（前端 socket.emit('message', payload)）
  socket.on('message', (msg: any) => {
    // ========== 安全检查：消息格式校验 ==========
    if (!validateMessage(msg)) {
      console.warn(`[安全] 消息格式校验失败: ${JSON.stringify(msg).slice(0, 100)}`);
      socket.emit('message', { type: 'error', message: '消息格式错误' });
      return;
    }

    // ========== 安全检查：消息频率限制 ==========
    // player_input消息单独处理，限制更宽松（游戏核心操作）
    if (msg.type === 'player_input') {
      if (!rateLimiter.checkPlayerInputRate(clientIP)) {
        console.warn(`[安全] player_input频率超限 IP=${clientIP}`);
        socket.emit('message', { type: 'error', message: '发送过快，请稍后再试' });
        return;
      }
    } else {
      // 其他消息使用普通频率限制
      if (!rateLimiter.checkMessageRate(clientIP)) {
        console.warn(`[安全] 消息频率超限 IP=${clientIP}`);
        socket.emit('message', { type: 'error', message: '发送过快，请稍后再试' });
        return;
      }
    }

    // ========== 使用安全包装的消息处理器 ==========
    const safeHandler = safeMessageHandler(
      () => {
        // 1) 客户端 -> 服务端 的房间管理消息
        if (CLIENT_EVENTS.has(msg.type as ClientToServerMessage['type'])) {
          handleClientMessage(socket, msg as ClientToServerMessage, clientIP);
          return;
        }

        // 2) 房主端 -> 全员 的状态广播消息
        if (HOST_BROADCAST_EVENTS.has(msg.type as ServerToClientMessage['type'])) {
          const binding = roomStore.getBinding(socket.id);
          if (!binding || !binding.isPCHost) return;
          io.to(binding.roomCode).emit('message', msg as ServerToClientMessage);
          return;
        }
      },
      (err) => {
        console.error(`[安全] 消息处理异常 socket=${socket.id}:`, err.message);
        socket.emit('message', { type: 'error', message: '服务器处理异常' });
      }
    );

    safeHandler();
  });

  socket.on('disconnect', (reason: string) => {
    console.log(`[WS] 断开: ${socket.id} (${reason}) 来自IP: ${clientIP}`);
    connectionLimiter.removeConnection(clientIP);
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

function handleClientMessage(socket: Socket, msg: ClientToServerMessage, clientIP: string) {
  switch (msg.type) {
    case 'create_room': {
      // ========== 安全检查：房间创建频率限制 ==========
      if (!rateLimiter.checkRoomCreate(clientIP)) {
        console.warn(`[安全] 房间创建频率超限 IP=${clientIP}`);
        send(socket, { type: 'error', message: '创建房间过快，请稍后再试' });
        return;
      }

      // ========== 安全检查：房间数上限 ==========
      if (!checkRoomLimit(roomStore.getStats().rooms)) {
        console.warn(`[安全] 房间数已达上限`);
        send(socket, { type: 'error', message: '服务器房间已满，请稍后再试' });
        return;
      }

      // PC端创建空房间，返回二维码供扫码加入
      const { room, hostToken } = roomStore.createRoom(msg.maxPlayers);
      roomStore.bind(socket.id, room.roomCode, '', true); // PC端绑定，标记为房主端但无 playerId
      socket.join(room.roomCode);
      send(socket, { type: 'room_created', roomCode: room.roomCode, hostToken });
      send(socket, { type: 'room_update', room });
      console.log(`[房间] 创建 ${room.roomCode} 等待玩家扫码加入 IP=${clientIP}`);
      break;
    }
    case 'join_room': {
      // ===== 检查：如果是PC端房主发送的join_room，则作为本地玩家加入 =====
      const existingBinding = roomStore.getBinding(socket.id);
      if (existingBinding && existingBinding.isPCHost) {
        // PC端房主发送join_room：本地玩家加入（不重新绑定socket）
        const result = roomStore.joinRoom(msg.roomCode, msg.nickname, msg.hostToken);
        if ('error' in result) {
          send(socket, { type: 'join_failed', reason: result.error });
          return;
        }
        const { room, playerId } = result;
        // 更新 binding 的 playerId（关键修复！）
        existingBinding.playerId = playerId;
        send(socket, { type: 'join_success', roomCode: room.roomCode, playerId, room, isHost: false });
        broadcastRoom(room.roomCode);
        console.log(`[房间] ${room.roomCode} PC端本地玩家加入: ${playerId}`);
        break;
      }

      // ===== 普通玩家加入（手机扫码） =====
      const result = roomStore.joinRoom(msg.roomCode, msg.nickname, msg.hostToken);
      if ('error' in result) {
        send(socket, { type: 'join_failed', reason: result.error });
        return;
      }
      const { room, playerId, isHost } = result;
      roomStore.bind(socket.id, room.roomCode, playerId, isHost);
      socket.join(room.roomCode);
      send(socket, { type: 'join_success', roomCode: room.roomCode, playerId, room, isHost });
      broadcastRoom(room.roomCode);
      console.log(`[房间] ${playerId} 加入 ${room.roomCode} ${isHost ? '(房主)' : ''}`);
      break;
    }
    case 'leave_room': {
      const binding = roomStore.getBinding(socket.id);
      if (!binding) return;
      const { room, empty } = roomStore.leaveRoom(binding.roomCode, binding.playerId);
      socket.leave(binding.roomCode);
      roomStore.unbind(socket.id);

      // ===== 改进：空房间不立即销毁，等待定时清理 =====
      if (empty) {
        console.log(`[房间] ${binding.roomCode} 已变空，等待自动清理...`);
      } else if (room) {
        broadcastRoom(room.roomCode);
      }
      break;
    }
    // ===== 新增：本地玩家退出（PC端房主发送） =====
    case 'local_player_leave': {
      const binding = roomStore.getBinding(socket.id);
      if (!binding || !binding.isPCHost) return; // 只有PC端房主能发送
      const room = roomStore.getRoom(binding.roomCode);
      if (!room) return;

      // 从房间移除本地玩家
      const { room: updatedRoom, empty } = roomStore.leaveRoom(binding.roomCode, msg.playerId);

      if (empty) {
        console.log(`[房间] ${binding.roomCode} 已变空，等待自动清理...`);
      } else if (updatedRoom) {
        broadcastRoom(binding.roomCode);
        console.log(`[房间] ${binding.roomCode} PC端本地玩家退出: ${msg.playerId}`);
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
    case 'select_skin': {
      const binding = roomStore.getBinding(socket.id);
      if (!binding) return;
      const room = roomStore.setSkin(binding.roomCode, binding.playerId, msg.skinId);
      if (room) broadcastRoom(room.roomCode);
      break;
    }
    case 'set_nickname': {
      const binding = roomStore.getBinding(socket.id);
      if (!binding) return;
      const room = roomStore.setNickname(binding.roomCode, binding.playerId, msg.nickname);
      if (room) broadcastRoom(room.roomCode);
      break;
    }
    case 'kick_player': {
      const binding = roomStore.getBinding(socket.id);
      if (!binding || !binding.isPCHost) return;
      const room = roomStore.kickPlayer(binding.roomCode, binding.playerId, msg.playerId);
      if (room) broadcastRoom(room.roomCode);
      break;
    }
    case 'start_game': {
      // ===== 改进：PC端房主才能开始游戏 =====
      const binding = roomStore.getBinding(socket.id);
      if (!binding || !binding.isPCHost) return; // 检查isPCHost而非isHost
      const room = roomStore.getRoom(binding.roomCode);
      if (!room) return;
      const online = room.players.filter((p) => p.online);
      if (online.length < GAME_CONFIG.minPlayers) {
        send(socket, { type: 'error', message: `至少需要 ${GAME_CONFIG.minPlayers} 人才能开局` });
        return;
      }
      // ===== 移除"全员准备"限制：PC端房主可以随时开局 =====
      // if (!online.every((p) => p.ready)) {
      //   send(socket, { type: 'error', message: '还有玩家未准备' });
      //   return;
      // }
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
      if (!binding || !binding.isPCHost) return;
      roomStore.resetForRestart(binding.roomCode);
      broadcastRoom(binding.roomCode);
      break;
    }
    case 'back_to_room': {
      const binding = roomStore.getBinding(socket.id);
      if (!binding || !binding.isPCHost) return;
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
      if (!binding || !binding.isPCHost) return;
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

  // ===== 核心改进：区分PC端房主和普通玩家 =====
  if (binding.isPCHost) {
    // PC端房主离线：销毁房间（房间主体离线）
    const room = roomStore.getRoom(binding.roomCode);
    if (room) {
      roomStore.deleteRoom(binding.roomCode);
      io.to(binding.roomCode).emit('message', { type: 'host_disconnected' } satisfies ServerToClientMessage);
      console.log(`[房间] ${binding.roomCode} PC端房主离线，房间销毁`);
    }
  } else {
    // 普通玩家离线：标记为offline，房间继续存在
    const { room, empty } = roomStore.markOffline(binding.roomCode, binding.playerId);

    if (empty) {
      console.log(`[房间] ${binding.roomCode} 所有玩家离线，等待PC端房主决定是否继续`);
    } else if (room) {
      broadcastRoom(room.roomCode);
      console.log(`[房间] ${binding.roomCode} 玩家 ${binding.playerId} 离线（普通玩家）`);
    }
  }
}

// 定时清理空房间（使用安全配置的清理时间）
setInterval(() => {
  const before = roomStore.getStats().rooms;
  roomStore.cleanupEmptyRooms(SECURITY_CONFIG.emptyRoomCleanupTtl);
  const after = roomStore.getStats().rooms;
  if (before !== after) {
    console.log(`[清理] 自动清理了 ${before - after} 个空房间`);
  }
}, 60_000);

// 优雅退出
const shutdown = (sig: string) => {
  console.log(`\n[服务器] 收到 ${sig}，正在关闭...`);
  io.close();
  httpServer.close();
  process.exit(0);
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// 确保静态目录存在
await mkdir(join(STATIC_ROOT, 'pc'), { recursive: true });
await mkdir(join(STATIC_ROOT, 'mobile'), { recursive: true });
