/**
 * 服务端安全防护模块
 *
 * 功能：
 * 1. WebSocket消息格式校验
 * 2. 单IP频率限制
 * 3. 全局异常捕获
 * 4. 房间数上限控制
 * 5. 连接数限制
 */
import type { ClientToServerMessage, ServerToClientMessage, PlayerColor } from '../../shared/types';
import { PLAYER_COLORS } from '../../shared/types';

// ========== 配置参数 ==========

export const SECURITY_CONFIG = {
  // 消息频率限制：单IP每秒最多多少条消息（不包括player_input）
  // player_input是游戏核心操作，频率高是正常的，单独处理
  messageRateLimit: 30,

  // player_input频率限制：单IP每秒最多多少条输入消息
  // 移动端20Hz输入频率是正常值，设置稍高的限制防止误拦截
  playerInputRateLimit: 50,

  // 房间创建限制：单IP每10秒最多创建多少个房间
  roomCreateLimit: 3,
  roomCreateWindow: 10_000, // 10秒

  // WebSocket连接数限制：单IP最多多少个并发连接
  wsConnectionLimit: 5,

  // 房间数上限
  maxRooms: 100,

  // 空房间自动清理时间（毫秒）
  emptyRoomCleanupTtl: 5 * 60 * 1000, // 5分钟

  // 昵称长度限制
  maxNicknameLength: 12,

  // 房间号长度限制
  roomCodeLength: 6,

  // 消息大小限制（字节）
  maxMessageSize: 10 * 1024, // 10KB

  // IP黑名单持续时间（毫秒）
  blacklistDuration: 60 * 60 * 1000, // 1小时
};

// ========== 频率限制器 ==========

interface RateLimitEntry {
  count: number;
  firstTime: number;
  lastTime: number;
}

class RateLimiter {
  private messageLimits = new Map<string, RateLimitEntry>();
  private playerInputLimits = new Map<string, RateLimitEntry>();
  private roomCreateLimits = new Map<string, RateLimitEntry>();

  constructor() {
    // 每分钟清理一次过期记录
    setInterval(() => this.cleanup(), 60_000);
  }

  /**
   * 检查消息频率限制
   * @param ip 客户端IP
   * @returns true表示允许，false表示超限
   */
  checkMessageRate(ip: string): boolean {
    const now = Date.now();
    const entry = this.messageLimits.get(ip);

    if (!entry) {
      this.messageLimits.set(ip, { count: 1, firstTime: now, lastTime: now });
      return true;
    }

    // 如果超过1秒，重置计数
    if (now - entry.firstTime > 1000) {
      entry.count = 1;
      entry.firstTime = now;
      entry.lastTime = now;
      return true;
    }

    // 检查是否超限
    if (entry.count >= SECURITY_CONFIG.messageRateLimit) {
      return false;
    }

    entry.count++;
    entry.lastTime = now;
    return true;
  }

  /**
   * 检查player_input频率限制（单独处理，限制更宽松）
   * @param ip 客户端IP
   * @returns true表示允许，false表示超限
   */
  checkPlayerInputRate(ip: string): boolean {
    const now = Date.now();
    const entry = this.playerInputLimits.get(ip);

    if (!entry) {
      this.playerInputLimits.set(ip, { count: 1, firstTime: now, lastTime: now });
      return true;
    }

    // 如果超过1秒，重置计数
    if (now - entry.firstTime > 1000) {
      entry.count = 1;
      entry.firstTime = now;
      entry.lastTime = now;
      return true;
    }

    // 检查是否超限（player_input限制更宽松）
    if (entry.count >= SECURITY_CONFIG.playerInputRateLimit) {
      return false;
    }

    entry.count++;
    entry.lastTime = now;
    return true;
  }

  /**
   * 检查房间创建限制
   * @param ip 客户端IP
   * @returns true表示允许，false表示超限
   */
  checkRoomCreate(ip: string): boolean {
    const now = Date.now();
    const entry = this.roomCreateLimits.get(ip);

    if (!entry) {
      this.roomCreateLimits.set(ip, { count: 1, firstTime: now, lastTime: now });
      return true;
    }

    // 如果超过时间窗口，重置计数
    if (now - entry.firstTime > SECURITY_CONFIG.roomCreateWindow) {
      entry.count = 1;
      entry.firstTime = now;
      entry.lastTime = now;
      return true;
    }

    // 检查是否超限
    if (entry.count >= SECURITY_CONFIG.roomCreateLimit) {
      return false;
    }

    entry.count++;
    entry.lastTime = now;
    return true;
  }

  /**
   * 清理过期记录
   */
  private cleanup() {
    const now = Date.now();
    const maxAge = 120_000; // 2分钟

    for (const [ip, entry] of this.messageLimits) {
      if (now - entry.lastTime > maxAge) {
        this.messageLimits.delete(ip);
      }
    }

    for (const [ip, entry] of this.playerInputLimits) {
      if (now - entry.lastTime > maxAge) {
        this.playerInputLimits.delete(ip);
      }
    }

    for (const [ip, entry] of this.roomCreateLimits) {
      if (now - entry.lastTime > maxAge) {
        this.roomCreateLimits.delete(ip);
      }
    }
  }
}

export const rateLimiter = new RateLimiter();

// ========== 消息格式校验器 ==========

/**
 * 校验消息格式是否合法
 * @param msg WebSocket消息对象
 * @returns true表示合法，false表示不合法
 */
export function validateMessage(msg: any): boolean {
  // 基础校验：必须有type字段且为字符串
  if (!msg || typeof msg.type !== 'string') {
    return false;
  }

  // 校验消息大小（防止超大消息）
  try {
    const msgSize = JSON.stringify(msg).length;
    if (msgSize > SECURITY_CONFIG.maxMessageSize) {
      console.warn(`[安全] 消息过大: ${msgSize}字节，来自类型 ${msg.type}`);
      return false;
    }
  } catch {
    return false;
  }

  // 根据消息类型进行详细校验
  switch (msg.type) {
    // ===== 客户端 -> 服务端消息 =====
    case 'create_room':
      return validateCreateRoom(msg);
    case 'join_room':
      return validateJoinRoom(msg);
    case 'leave_room':
      return true; // 无参数
    case 'player_ready':
      return typeof msg.ready === 'boolean';
    case 'select_color':
      return validateColor(msg.color);
    case 'select_skin':
      return validateSkinId(msg.skinId);
    case 'set_nickname':
      return validateNickname(msg.nickname);
    case 'kick_player':
      return typeof msg.playerId === 'string' && msg.playerId.length > 0;
    case 'start_game':
      return true; // 无参数
    case 'player_input':
      return validatePlayerInput(msg.input);
    case 'pause_game':
      return typeof msg.paused === 'boolean';
    case 'restart_game':
      return true; // 无参数
    case 'back_to_room':
      return true; // 无参数
    case 'local_player_leave':
      return typeof msg.playerId === 'string' && msg.playerId.length > 0;

    // ===== 房主端广播消息（ServerToClientMessage） =====
    // PC端作为房主，需要广播这些消息给房间内的手机玩家
    case 'game_state':
      // 游戏状态广播，允许通过（房主端发送）
      return true;
    case 'kill_event':
      // 击杀事件广播，允许通过（房主端发送）
      return typeof msg.killerId === 'string' || msg.killerId === null;
    case 'game_over':
      // 游戏结束广播，允许通过（房主端发送）
      return true;

    // ===== 其他消息 =====
    default:
      // 未知的消息类型，拒绝
      console.warn(`[安全] 未知的消息类型: ${msg.type}`);
      return false;
  }
}

function validateCreateRoom(msg: any): boolean {
  // maxPlayers可选，如果提供必须是数字且在合理范围内
  if (msg.maxPlayers !== undefined) {
    if (typeof msg.maxPlayers !== 'number' || msg.maxPlayers < 2 || msg.maxPlayers > 10) {
      return false;
    }
  }
  return true;
}

function validateJoinRoom(msg: any): boolean {
  // roomCode必须存在且格式正确
  if (typeof msg.roomCode !== 'string' || msg.roomCode.length !== SECURITY_CONFIG.roomCodeLength) {
    return false;
  }

  // roomCode只能是数字
  if (!/^\d{6}$/.test(msg.roomCode)) {
    return false;
  }

  // nickname可选，如果提供必须合法
  if (msg.nickname !== undefined && !validateNickname(msg.nickname)) {
    return false;
  }

  // hostToken可选，如果提供必须是字符串
  if (msg.hostToken !== undefined && typeof msg.hostToken !== 'string') {
    return false;
  }

  return true;
}

function validateColor(color: any): boolean {
  if (typeof color !== 'string') {
    return false;
  }
  // 颜色必须在预设颜色列表中
  return PLAYER_COLORS.includes(color as PlayerColor);
}

function validateSkinId(skinId: any): boolean {
  if (typeof skinId !== 'string') {
    return false;
  }
  // skinId必须是非空字符串且长度不超过50
  if (skinId.length === 0 || skinId.length > 50) {
    return false;
  }
  // 简单的格式校验：只允许字母、数字、下划线
  if (!/^[\w]+$/.test(skinId)) {
    return false;
  }
  return true;
}

function validateNickname(nickname: any): boolean {
  if (typeof nickname !== 'string') {
    return false;
  }
  // 长度限制
  const trimmed = nickname.trim();
  if (trimmed.length === 0 || trimmed.length > SECURITY_CONFIG.maxNicknameLength) {
    return false;
  }
  // 禁止特殊字符（简单的防注入）
  // 允许中文、英文、数字、空格、下划线
  if (!/^[\u4e00-\u9fa5a-zA-Z0-9_\s]+$/.test(trimmed)) {
    return false;
  }
  return true;
}

function validatePlayerInput(input: any): boolean {
  if (!input || typeof input !== 'object') {
    return false;
  }
  // input对象应该包含控制信息，但不超过10个字段
  const keys = Object.keys(input);
  if (keys.length > 10) {
    return false;
  }
  // 每个字段的值应该是简单类型（数字、布尔、字符串）
  for (const key of keys) {
    const val = input[key];
    if (typeof val !== 'number' && typeof val !== 'boolean' && typeof val !== 'string') {
      return false;
    }
    // 字符串长度限制
    if (typeof val === 'string' && val.length > 50) {
      return false;
    }
  }
  return true;
}

// ========== IP黑名单 ==========

class IPBlacklist {
  private blacklist = new Map<string, number>(); // ip -> expireTime

  constructor() {
    // 每分钟清理一次过期黑名单
    setInterval(() => this.cleanup(), 60_000);
  }

  /**
   * 将IP加入黑名单
   * @param ip 客户端IP
   * @param duration 持续时间（毫秒），默认1小时
   */
  add(ip: string, duration: number = SECURITY_CONFIG.blacklistDuration): void {
    this.blacklist.set(ip, Date.now() + duration);
    console.warn(`[安全] IP ${ip} 已加入黑名单，持续 ${duration / 1000} 秒`);
  }

  /**
   * 检查IP是否在黑名单中
   * @param ip 客户端IP
   * @returns true表示被黑，false表示正常
   */
  isBlocked(ip: string): boolean {
    const expireTime = this.blacklist.get(ip);
    if (!expireTime) return false;

    if (Date.now() > expireTime) {
      this.blacklist.delete(ip);
      return false;
    }

    return true;
  }

  /**
   * 清理过期黑名单
   */
  private cleanup() {
    const now = Date.now();
    for (const [ip, expireTime] of this.blacklist) {
      if (now > expireTime) {
        this.blacklist.delete(ip);
      }
    }
  }
}

export const ipBlacklist = new IPBlacklist();

// ========== 连接数限制器 ==========

class ConnectionLimiter {
  private connections = new Map<string, number>(); // ip -> count

  /**
   * 增加连接计数
   * @param ip 客户端IP
   * @returns true表示允许，false表示超限
   */
  addConnection(ip: string): boolean {
    const count = this.connections.get(ip) || 0;
    if (count >= SECURITY_CONFIG.wsConnectionLimit) {
      return false;
    }
    this.connections.set(ip, count + 1);
    return true;
  }

  /**
   * 减少连接计数
   * @param ip 客户端IP
   */
  removeConnection(ip: string): void {
    const count = this.connections.get(ip) || 0;
    if (count <= 1) {
      this.connections.delete(ip);
    } else {
      this.connections.set(ip, count - 1);
    }
  }

  /**
   * 获取IP当前连接数
   */
  getConnectionCount(ip: string): number {
    return this.connections.get(ip) || 0;
  }
}

export const connectionLimiter = new ConnectionLimiter();

// ========== 全局异常捕获 ==========

/**
 * 安全处理WebSocket消息
 * 如果处理过程中出现错误，不会影响其他连接
 *
 * @param handler 消息处理函数
 * @param errorHandler 错误处理函数（可选）
 * @returns 包装后的安全处理函数
 */
export function safeMessageHandler<T extends (...args: any[]) => any>(
  handler: T,
  errorHandler?: (error: Error, ...args: any[]) => void
): T {
  return ((...args: any[]) => {
    try {
      return handler(...args);
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      console.error(`[安全] 消息处理异常:`, err.message, err.stack);

      if (errorHandler) {
        try {
          errorHandler(err, ...args);
        } catch (handlerError) {
          console.error(`[安全] 错误处理器也失败了:`, handlerError);
        }
      }
    }
  }) as T;
}

// ========== 获取客户端真实IP ==========

/**
 * 从Socket.IO连接中获取真实IP
 * 考虑Nginx反向代理传递的X-Forwarded-For头部
 *
 * @param socket Socket.IO Socket对象
 * @returns 客户端真实IP
 */
export function getClientIP(socket: any): string {
  // Socket.IO v4: socket.handshake.address
  const directIP = socket.handshake?.address || 'unknown';

  // 检查X-Forwarded-For头部（Nginx传递）
  const forwardedFor = socket.handshake?.headers?.['x-forwarded-for'];
  if (forwardedFor) {
    // X-Forwarded-For格式: client, proxy1, proxy2
    // 第一个IP是客户端真实IP
    const ips = forwardedFor.split(',').map((ip: string) => ip.trim());
    if (ips.length > 0 && ips[0]) {
      return ips[0];
    }
  }

  // 检查X-Real-IP头部（Nginx传递）
  const realIP = socket.handshake?.headers?.['x-real-ip'];
  if (realIP) {
    return realIP;
  }

  // 没有代理头部时，使用直连IP
  // 去除端口号（格式可能是 ::ffff:192.168.1.1 或 192.168.1.1:12345）
  const ipWithoutPort = directIP.replace(/:\d+$/, '').replace(/^::ffff:/, '');
  return ipWithoutPort;
}

// ========== 房间数上限检查 ==========

/**
 * 检查房间数是否达到上限
 * @param currentRoomCount 当前房间数
 * @returns true表示允许创建，false表示已达上限
 */
export function checkRoomLimit(currentRoomCount: number): boolean {
  return currentRoomCount < SECURITY_CONFIG.maxRooms;
}