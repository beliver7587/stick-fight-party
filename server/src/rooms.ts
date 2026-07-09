/**
 * 房间管理服务
 * - 内存存储，无持久化（架构方案一：服务端零业务运算）
 * - 维护 socket <-> room/player 映射
 * - 仅做消息转发所需的元数据管理，不参与任何游戏逻辑
 */
import type { Player, Room, PlayerColor } from '../../shared/types';
import { PLAYER_COLORS, GAME_CONFIG } from '../../shared/types';
import { SERVER_CONFIG } from './config.ts';

/** socket.id -> 房间内身份 */
interface SocketBinding {
  roomCode: string;
  playerId: string; // 空字符串表示PC端房主（不是玩家）
  isPCHost: boolean; // 是否是PC端房主（设备作为房间主体）
}

class RoomStore {
  /** roomCode -> Room */
  private rooms = new Map<string, Room>();
  /** socket.id -> binding */
  private bindings = new Map<string, SocketBinding>();

  // ---------- 房间号生成 ----------

  private generateRoomCode(): string {
    const chars = '0123456789';
    let code = '';
    do {
      code = '';
      for (let i = 0; i < SERVER_CONFIG.roomCodeLength; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }
    } while (this.rooms.has(code));
    return code;
  }

  private generatePlayerId(): string {
    return 'p_' + Math.random().toString(36).slice(2, 10);
  }

  // ---------- 房间生命周期 ----------

  /** 创建空房间，PC端不自动成为玩家，所有人需扫码加入 */
  createRoom(maxPlayers?: number): { room: Room; hostToken: string } {
    const roomCode = this.generateRoomCode();
    const hostToken = 'host_' + Math.random().toString(36).slice(2, 10); // PC端房主凭证

    const room: Room = {
      roomCode,
      hostId: 'PC_HOST', // PC端才是房主（设备作为房间主体）
      players: [], // 空房间，所有玩家都是普通玩家（无房主玩家）
      maxPlayers: Math.min(
        Math.max(maxPlayers ?? SERVER_CONFIG.defaultMaxPlayers, GAME_CONFIG.minPlayers),
        GAME_CONFIG.maxPlayers,
      ),
      phase: 'waiting',
      createdAt: Date.now(),
      hostToken, // 存储PC端房主凭证
    };
    this.rooms.set(roomCode, room);
    console.log(`[房间] ${roomCode} 创建成功（PC端房主）`);
    return { room, hostToken };
  }

  joinRoom(roomCode: string, nickname: string, hostToken?: string): { room: Room; playerId: string; isHost: boolean } | { error: string } {
    const room = this.rooms.get(roomCode);
    if (!room) return { error: '房间不存在' };

    // ===== 改进：允许游戏开始后加入（随时参战） =====
    // 移除限制：room.phase === 'playing' 时仍可加入
    // 但需要检查是否已达到最大玩家数
    const onlineCount = room.players.filter((p) => p.online).length;
    if (onlineCount >= room.maxPlayers) return { error: '房间已满' };

    const playerId = this.generatePlayerId();
    // 选择未被占用的颜色
    const usedColors = new Set(room.players.map((p) => p.color));
    const color = PLAYER_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_COLORS[0];

    // ===== 改进：所有玩家都是普通玩家，PC端才是房主 =====
    // 移除"第一个加入的人成为房主"的逻辑
    const isHost = false; // 所有玩家都是普通玩家

    const player: Player = {
      id: playerId,
      nickname: this.sanitizeNickname(nickname),
      color,
      skinId: 'free_red', // 默认红色皮肤
      ready: false,
      isHost, // 所有玩家 isHost = false
      score: 0,
      kills: 0,
      deaths: 0,
      online: true,
    };
    room.players.push(player);

    // ===== 游戏开始后加入的处理 =====
    if (room.phase === 'playing') {
      console.log(`[房间] ${room.roomCode} 游戏进行中新玩家加入: ${playerId}`);
      // 这里需要通知游戏引擎添加新玩家（在服务器端消息处理中实现）
    }

    return { room, playerId, isHost };
  }

  leaveRoom(roomCode: string, playerId: string): { room: Room | null; wasHost: boolean; empty: boolean } {
    const room = this.rooms.get(roomCode);
    if (!room) return { room: null, wasHost: false, empty: true };
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { room, wasHost: false, empty: room.players.length === 0 };

    // ===== 简化：所有玩家都是普通玩家，没有房主玩家概念 =====
    room.players = room.players.filter((p) => p.id !== playerId);

    // 所有玩家离开后，标记为空房间（等待定时清理，但房间仍然存在，只要PC端在线）
    if (room.players.length === 0) {
      console.log(`[房间] ${roomCode} 所有玩家离线，等待PC端决定是否继续`);
      return { room, wasHost: false, empty: true };
    }

    return { room, wasHost: false, empty: false };
  }

  // 仅标记掉线，不立即移除（给重连机会）。PC端离线才销毁房间。
  markOffline(roomCode: string, playerId: string): { room: Room | null; empty: boolean; wasHost: boolean } {
    const room = this.rooms.get(roomCode);
    if (!room) return { room: null, empty: true, wasHost: false };
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return { room, empty: room.players.length === 0, wasHost: false };

    // ===== 简化：所有玩家都是普通玩家 =====
    player.online = false;

    // 检查是否还有在线玩家
    const onlinePlayers = room.players.filter((p) => p.online);
    const empty = onlinePlayers.length === 0;

    // 只有当所有玩家都离线时才标记为空房间（不立即销毁，等待定时清理）
    return { room, empty, wasHost: false };
  }

  getRoom(roomCode: string): Room | undefined {
    return this.rooms.get(roomCode);
  }

  // ===== 新增：手动销毁房间（PC端离线时调用） =====
  deleteRoom(roomCode: string): boolean {
    const room = this.rooms.get(roomCode);
    if (!room) return false;
    this.rooms.delete(roomCode);
    console.log(`[房间] ${roomCode} 手动销毁`);
    return true;
  }

  // ---------- 玩家操作 ----------

  setReady(roomCode: string, playerId: string, ready: boolean): Room | null {
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const player = room.players.find((p) => p.id === playerId);
    if (player) player.ready = ready;
    return room;
  }

  setColor(roomCode: string, playerId: string, color: PlayerColor): Room | null {
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return room;
    // 颜色冲突检测
    const conflict = room.players.find((p) => p.id !== playerId && p.color === color);
    if (conflict) return room; // 冲突则忽略
    player.color = color;
    return room;
  }

  setNickname(roomCode: string, playerId: string, nickname: string): Room | null {
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return room;
    player.nickname = this.sanitizeNickname(nickname);
    return room;
  }

  // ===== 新增：设置玩家皮肤 =====
  setSkin(roomCode: string, playerId: string, skinId: string): Room | null {
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return room;
    player.skinId = skinId;
    return room;
  }

  kickPlayer(roomCode: string, hostId: string, targetId: string): Room | null {
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    if (room.hostId !== hostId) return null;
    room.players = room.players.filter((p) => p.id !== targetId);
    return room;
  }

  setPhase(roomCode: string, phase: Room['phase']): Room | null {
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    room.phase = phase;
    return room;
  }

  resetForRestart(roomCode: string): Room | null {
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    room.phase = 'waiting';
    for (const p of room.players) {
      p.ready = false;
      p.score = 0;
      p.kills = 0;
      p.deaths = 0;
      p.online = true;
    }
    return room;
  }

  // ---------- 绑定管理 ----------

  bind(socketId: string, roomCode: string, playerId: string, isPCHost: boolean) {
    this.bindings.set(socketId, { roomCode, playerId, isPCHost });
  }

  unbind(socketId: string): SocketBinding | undefined {
    const b = this.bindings.get(socketId);
    this.bindings.delete(socketId);
    return b;
  }

  getBinding(socketId: string): SocketBinding | undefined {
    return this.bindings.get(socketId);
  }

  // ===== 新增：检查是否是PC端房主 =====
  isPCHost(socketId: string): boolean {
    const binding = this.bindings.get(socketId);
    return binding?.isPCHost ?? false;
  }

  // ---------- 清理 ----------

  /** 清理超过 TTL 的空房间 */
  cleanupEmptyRooms(customTtl?: number) {
    const now = Date.now();
    const ttl = customTtl ?? SERVER_CONFIG.emptyRoomTtl;
    for (const [code, room] of this.rooms) {
      const onlineCount = room.players.filter((p) => p.online).length;
      if (onlineCount === 0 && now - room.createdAt > ttl) {
        this.rooms.delete(code);
        console.log(`[清理] 空房间 ${code} 已自动销毁（超过${Math.floor(ttl / 60000)}分钟）`);
      }
    }
  }

  // ---------- 工具 ----------

  private sanitizeNickname(name: string): string {
    const trimmed = (name ?? '').trim().slice(0, 12);
    return trimmed || '玩家' + Math.floor(Math.random() * 1000);
  }

  getStats() {
    let onlinePlayers = 0;
    for (const room of this.rooms.values()) {
      onlinePlayers += room.players.filter((p) => p.online).length;
    }
    return {
      rooms: this.rooms.size,
      onlinePlayers,
      bindings: this.bindings.size,
      uptime: process.uptime(),
    };
  }
}

export const roomStore = new RoomStore();
