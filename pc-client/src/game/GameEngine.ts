/**
 * 游戏引擎 - 房主端权威运算
 * 负责：物理模拟、碰撞检测、武器战斗、击杀/复活、状态同步
 * 运行频率：60Hz 物理步进，30Hz 状态广播
 *
 * 实现说明：采用自研轻量 AABB 物理而非 Matter.js，
 * 原因：平台格斗需要精准的"贴地/二段跳/击退"手感，
 * 自研物理包体更小、控制更直接、性能更优（适配低端主机）。
 */
import type {
  GameState,
  PlayerState,
  PlayerInput,
  Platform,
  Spike,
  WeaponType,
  WeaponPickup,
  Projectile,
  PlayerRank,
  WeaponConfig,
  VisualEvent,
} from '@shared/types';
import { GAME_CONFIG, WEAPON_CONFIGS } from '@shared/types';
import { HEALTH_CONFIG, WEAPON_DAMAGE_CONFIG } from '@shared/health-config';
import { SKIN_ID_MAP } from '@shared/skin-config';
import { WEAPON_ATTACK_CONFIGS, RELOAD_CONFIG, EMPTY_MAG_CONFIG, type WeaponAttackConfig } from '@shared/weapon-attack-config';
import { generateMap, SeededRandom, randomWeaponType, type GeneratedMap } from './MapGenerator.ts';

const PLAYER_W = 26;
const PLAYER_H = 46;

// ===== 操作手感优化参数 =====
// 重力系统
const GRAVITY_RISING = GAME_CONFIG.gravityRising; // 上升阶段重力（更轻）
const GRAVITY_FALLING = GAME_CONFIG.gravityFalling; // 下落阶段重力（更快）

// 水平移动系统（加速度+摩擦力模式）
const MOVE_SPEED_MAX = GAME_CONFIG.moveSpeed; // 最大速度
const GROUND_ACCEL = GAME_CONFIG.groundAcceleration; // 地面起步加速度
const AIR_ACCEL = GAME_CONFIG.airAcceleration; // 空中加速度（60%-70%地面）
const GROUND_FRICTION = GAME_CONFIG.groundFriction; // 地面停止减速度（0.2s归零）
const AIR_FRICTION = GAME_CONFIG.airFriction; // 空中停止减速度（0.3s归零）

// 跳跃系统
const JUMP_FORCE_MIN = GAME_CONFIG.jumpForceMin;
const JUMP_FORCE_MAX = GAME_CONFIG.jumpForceMax;
const MAX_JUMPS = GAME_CONFIG.maxJumps;
const COYOTE_TIME = GAME_CONFIG.coyoteTime;
const JUMP_BUFFER_TIME = GAME_CONFIG.jumpBufferTime;
const JUMP_DOUBLE_DELAY = GAME_CONFIG.jumpDoubleDelay;
const JUMP_DOUBLE_RATIO = GAME_CONFIG.jumpDoubleForceRatio;
const INPUT_BUFFER_TIME = GAME_CONFIG.inputBufferTime;
const ATTACK_MOVE_RATIO = GAME_CONFIG.attackMoveSpeedRatio;
const ATTACK_CANCEL_WINDOW = GAME_CONFIG.attackCancelWindow;

// ===== 下跳穿越平台配置 =====
const DROP_PLATFORM_DISABLE_TIME = GAME_CONFIG.dropPlatformDisableTime;
const DROP_BOTTOM_PLATFORM_PROTECTION = GAME_CONFIG.dropBottomPlatformProtection;
const DROP_SPIKE_PROTECTION = GAME_CONFIG.dropSpikeProtection;

export interface EngineCallbacks {
  onKill: (killerId: string | null, victimId: string, weapon: string) => void;
  onGameOver: (rankings: PlayerRank[]) => void;
}

interface InputBuffer {
  jump: { pressed: boolean; timestamp: number };
  attack: { pressed: boolean; timestamp: number };
  drop: { pressed: boolean; timestamp: number }; // 下跳输入缓冲
}

interface PlayerRuntime extends PlayerState {
  // ===== 新增：操作手感优化字段 =====
  respawnAt: number;
  lastAttackedAt: number;
  input: PlayerInput;
  hitFlashUntil: number;

  // 土狼时间系统
  lastOnGroundTime: number; // 最后在地面时间（用于土狼时间）
  coyoteAvailable: boolean; // 是否处于土狼时间窗口

  // 跳跃缓冲系统
  jumpBuffered: boolean; // 是否有跳跃缓冲
  jumpBufferTime: number; // 跳跃缓冲时间戳

  // 输入缓冲系统
  inputBuffer: InputBuffer; // 输入缓冲队列

  // 攻击系统
  attackStartTime: number; // 攻击开始时间
  attackPhase: 'none' | 'windup' | 'hit' | 'recovery'; // 攻击阶段
  canCancelAttack: boolean; // 是否可以取消攻击（后摇阶段）

  // 物理插值系统
  prevX: number; // 上一帧位置（用于渲染插值）
  prevY: number;
  prevVx: number;
  prevVy: number;

  // 状态追踪
  wasOnGround: boolean; // 上帧是否在地面
  jumpStartTime: number; // 跳跃开始时间（用于长短按检测）
  jumpHeld: boolean; // 是否持续按住跳跃键

  // 下跳穿越平台系统
  dropHeld: boolean; // 是否持续按住下跳键（边沿触发）
  disabledPlatformId: string | null; // 当前被禁用的平台ID（临时禁用碰撞）
  dropStartTime: number; // 下跳开始时间（用于恢复碰撞）

  // ===== 新增：射击系统字段 =====
  /** 当前弹匣弹药 */
  ammoInMagazine: number;
  /** 总储备弹药 */
  totalAmmo: number;
  /** 是否正在换弹 */
  isReloading: boolean;
  /** 换弹开始时间戳 */
  reloadStartTime: number;
  /** 当前扩散角度（弧度） */
  spreadAngle: number;
  /** 连续射击次数 */
  consecutiveShots: number;
  /** 是否为空仓状态 */
  isEmptyMag: boolean;
  /** 上次射击时间戳 */
  lastFireTime: number;
  /** 是否可射击（用于半自动模式检测） */
  canFire: boolean;
  /** 全自动模式：是否正在按住射击 */
  autoFireHeld: boolean;
}

export class GameEngine {
  private map: GeneratedMap;
  private players = new Map<string, PlayerRuntime>();
  private projectiles: Projectile[] = [];
  private weapons: WeaponPickup[] = [];
  private startTime: number;
  private lastWeaponSpawn: number;
  private endTime: number;
  private paused = false;
  private ended = false;
  private callbacks: EngineCallbacks;
  private rng: SeededRandom;
  private killCounts = new Map<string, number>();
  private deathCounts = new Map<string, number>();
  private playerMeta: Map<string, { nickname: string; color: PlayerState['color']; skinId: string }>;

  // ===== 视觉反馈事件池（新增） =====
  private visualEvents: VisualEvent[] = [];

  constructor(
    seed: number,
    playerIds: string[],
    meta: Map<string, { nickname: string; color: PlayerState['color']; skinId: string }>,
    callbacks: EngineCallbacks,
  ) {
    this.callbacks = callbacks;
    this.playerMeta = meta;
    this.rng = new SeededRandom(seed ^ 0x9e3779b9);
    this.map = generateMap(seed, playerIds.length);
    this.startTime = Date.now();
    this.endTime = this.startTime + GAME_CONFIG.matchDuration;
    this.lastWeaponSpawn = this.startTime;

    // 初始化玩家：随机分布在地面平台
    for (const id of playerIds) {
      const m = meta.get(id);
      if (!m) continue;
      const spawnPlatform = this.pickSpawnPlatform();
      this.players.set(id, this.createPlayer(id, m.nickname, m.color, m.skinId || 'free_red', spawnPlatform));
      this.killCounts.set(id, 0);
      this.deathCounts.set(id, 0);
    }
  }

  // ===== 新增：游戏开始后动态添加新玩家（随时参战） =====
  addPlayer(id: string, nickname: string, color: PlayerState['color'], skinId: string = 'free_red') {
    if (this.players.has(id)) {
      console.log(`[GameEngine] 玩家 ${id} 已存在，跳过添加`);
      return;
    }

    // 更新玩家元数据
    this.playerMeta.set(id, { nickname, color, skinId });

    // 选择随机平台生成玩家
    const spawnPlatform = this.pickSpawnPlatform();
    const newPlayer = this.createPlayer(id, nickname, color, skinId, spawnPlatform);

    // 给新玩家无敌时间（防止刚加入就被秒杀）
    newPlayer.invincibleUntil = Date.now() + GAME_CONFIG.invincibleDuration * 2;

    this.players.set(id, newPlayer);
    this.killCounts.set(id, 0);
    this.deathCounts.set(id, 0);

    console.log(`[GameEngine] 新玩家加入: ${id} (${nickname}), 位置: (${newPlayer.x.toFixed(1)}, ${newPlayer.y.toFixed(1)})`);
  }

  // ===== 新增：获取当前玩家列表（供Game.tsx检查新玩家加入） =====
  getPlayers(): Map<string, PlayerRuntime> {
    return this.players;
  }

  // ===== 新增：移除离线玩家（游戏进行中） =====
  removePlayer(id: string) {
    if (!this.players.has(id)) {
      console.log(`[GameEngine] 玩家 ${id} 不存在，跳过移除`);
      return;
    }

    this.players.delete(id);
    this.killCounts.delete(id);
    this.deathCounts.delete(id);
    this.playerMeta.delete(id);

    console.log(`[GameEngine] 玩家离线移除: ${id}`);
  }

  private pickSpawnPlatform(): Platform {
    const groundPlatforms = this.map.platforms.filter((p) => p.y > this.map.mapHeight - 120);
    const pool = groundPlatforms.length > 0 ? groundPlatforms : this.map.platforms;
    return pool[Math.floor(this.rng.next() * pool.length)];
  }

  private createPlayer(id: string, nickname: string, color: PlayerState['color'], skinId: string, platform: Platform): PlayerRuntime {
    const now = Date.now();

    // ===== 从skinConfig获取皮肤颜色（特效皮肤固定颜色） =====
    const skinConfig = SKIN_ID_MAP[skinId] || SKIN_ID_MAP['free_red'];
    const skinColor = skinConfig.colors.primary ?
      `#${skinConfig.colors.primary.toString(16).padStart(6, '0')}` as PlayerState['color'] : color;

    // ===== 初始化武器攻击配置 =====
    const weaponConfig = WEAPON_ATTACK_CONFIGS['fist'];

    return {
      id,
      x: platform.x + platform.w / 2,
      y: platform.y - PLAYER_H - 2,
      vx: 0,
      vy: 0,
      facing: 1,
      color: skinColor, // 使用皮肤颜色而非默认color
      nickname,
      alive: true,
      invincibleUntil: now + GAME_CONFIG.invincibleDuration,
      weapon: 'pistol', // 默认武器改为手枪（移除拳头近战）
      weaponAmmo: -1,
      ammoCooldown: 0,
      state: 'idle',
      jumpsLeft: MAX_JUMPS,
      respawnAt: 0,
      lastAttackedAt: 0,
      input: { moveX: 0, jump: false, attack: false, drop: false },
      hitFlashUntil: 0,

      // ===== 初始化新字段 =====
      lastOnGroundTime: now,
      coyoteAvailable: true,
      jumpBuffered: false,
      jumpBufferTime: 0,
      inputBuffer: {
        jump: { pressed: false, timestamp: 0 },
        attack: { pressed: false, timestamp: 0 },
        drop: { pressed: false, timestamp: 0 },
      },
      attackStartTime: 0,
      attackPhase: 'none',
      canCancelAttack: false,
      prevX: platform.x + platform.w / 2,
      prevY: platform.y - PLAYER_H - 2,
      prevVx: 0,
      prevVy: 0,
      wasOnGround: true,
      jumpStartTime: 0,
      jumpHeld: false,

      // ===== 下跳穿越平台初始化 =====
      dropHeld: false,
      disabledPlatformId: null,
      dropStartTime: 0,

      // ===== 血量系统初始化 =====
      hp: HEALTH_CONFIG.maxHealth,
      maxHp: HEALTH_CONFIG.maxHealth,
      lastHitTime: 0,
      damageDealt: 0,
      damageReceived: 0,

      // ===== 皮肤系统初始化 =====
      skinId: skinId,

      // ===== 动画系统初始化 =====
      animState: 'idle',
      animTransition: 0,
      animTimestamp: now,

      // ===== 射击系统初始化 =====
      ammoInMagazine: weaponConfig.magazineSize,
      totalAmmo: weaponConfig.totalAmmo,
      isReloading: false,
      reloadStartTime: 0,
      spreadAngle: weaponConfig.spreadBase,
      consecutiveShots: 0,
      isEmptyMag: false,
      lastFireTime: 0,
      canFire: true,
      autoFireHeld: false,
    };
  }

  // ---------- 输入处理（立即响应，添加输入缓冲） ----------
  setInput(playerId: string, input: PlayerInput) {
    const p = this.players.get(playerId);
    if (!p) return;

    const now = Date.now();

    // ===== 日志输出：输入接收 =====
    if (input.moveX !== p.input.moveX) {
      console.log(`[输入] ${playerId} 移动: ${input.moveX} (时间: ${now})`);
    }

    // 立即响应移动输入（无节流）
    p.input.moveX = input.moveX;

    // 跳跃输入缓冲（边沿触发，记录时间戳）
    if (input.jump && !p.jumpHeld) {
      console.log(`[输入] ${playerId} 跳跃按下 (时间: ${now}, 缓冲有效期限: ${now + INPUT_BUFFER_TIME})`);
      p.inputBuffer.jump = { pressed: true, timestamp: now };
      p.jumpHeld = true;
    } else if (!input.jump) {
      p.jumpHeld = false;
    }

    // 攻击输入缓冲（边沿触发，记录时间戳）
    if (input.attack) {
      console.log(`[输入] ${playerId} 攻击按下 (时间: ${now})`);
      p.inputBuffer.attack = { pressed: true, timestamp: now };
    }

    // ===== 下跳输入缓冲（边沿触发，记录时间戳） =====
    if (input.drop && !p.dropHeld) {
      console.log(`[输入] ${playerId} 下跳按下 (时间: ${now})`);
      p.inputBuffer.drop = { pressed: true, timestamp: now };
      p.dropHeld = true;
    } else if (!input.drop) {
      p.dropHeld = false;
    }

    // 保存原始输入（用于后续判定）
    p.input.jump = input.jump;
    p.input.attack = input.attack;
    p.input.drop = input.drop ?? false; // 兼容旧输入（可能没有drop字段）
  }

  // ---------- 主循环 ----------

  /** 每帧步进 dt（毫秒） */
  step(now: number) {
    if (this.paused || this.ended) return;

    // 时间结束
    if (now >= this.endTime) {
      this.endGame();
      return;
    }

    // 武器刷新
    if (now - this.lastWeaponSpawn >= GAME_CONFIG.weaponRefreshInterval) {
      this.lastWeaponSpawn = now;
      this.spawnWeapons(now);
    }
    // 首次武器延迟
    const sinceStart = now - this.startTime;
    if (sinceStart >= GAME_CONFIG.firstWeaponDelay && this.weapons.length === 0 && this.lastWeaponSpawn === this.startTime) {
      this.lastWeaponSpawn = now;
      this.spawnWeapons(now);
    }

    // 清理过期武器
    this.weapons = this.weapons.filter((w) => now - w.spawnedAt < GAME_CONFIG.weaponExpireTime);

    // 更新玩家
    for (const p of this.players.values()) {
      this.updatePlayer(p, now);
    }

    // 更新弹丸
    this.updateProjectiles(now);

    // 清理死亡玩家复活
    for (const p of this.players.values()) {
      if (!p.alive && now >= p.respawnAt) {
        this.respawn(p, now);
      }
    }
  }

  private updatePlayer(p: PlayerRuntime, now: number) {
    if (!p.alive) return;

    const cfg = WEAPON_CONFIGS[p.weapon];
    // 冷却递减
    if (p.ammoCooldown > 0) p.ammoCooldown = Math.max(0, p.ammoCooldown - 16);

    // ===== 保存上一帧状态（物理插值） =====
    p.prevX = p.x;
    p.prevY = p.y;
    p.prevVx = p.vx;
    p.prevVy = p.vy;

    // ===== 冷却递减 =====
    if (p.ammoCooldown > 0) p.ammoCooldown = Math.max(0, p.ammoCooldown - 16.67);

    // ===== 水平移动系统（加速度+摩擦力模式） =====
    // 目标：跟手、平滑、无滑步感
    const moveX = p.input.moveX;
    const onGround = p.vy === 0;

    // 选择地面或空中参数
    const accel = onGround ? GROUND_ACCEL : AIR_ACCEL;
    const friction = onGround ? GROUND_FRICTION : AIR_FRICTION;

    if (moveX !== 0) {
      // ===== 加速阶段：向目标速度靠近 =====
      // 计算目标速度（按方向）
      const targetSpeed = moveX * MOVE_SPEED_MAX;

      // 计算速度差（需要加速的方向）
      const diff = targetSpeed - p.vx;

      // 加速度力：每帧速度变化 = accel * dt
      // dt = 0.01667秒（60fps）
      const accelForce = Math.sign(diff) * accel * 0.01667;

      // 攻击时保留50%移动速度
      const moveRatio = p.attackPhase !== 'none' ? ATTACK_MOVE_RATIO : 1.0;
      p.vx += accelForce * moveRatio;

      // 限制最大速度（防止超速）
      if (Math.abs(p.vx) > MOVE_SPEED_MAX * moveRatio) {
        p.vx = Math.sign(p.vx) * MOVE_SPEED_MAX * moveRatio;
      }

      // 更新朝向
      p.facing = moveX > 0 ? 1 : -1;

    } else {
      // ===== 减速阶段：摩擦力平滑归零 =====
      // 松开方向键后，使用摩擦力减速
      // 关键：不能骤停，否则有"刹车感"

      // 摩擦力减速度：每帧速度变化 = friction * dt
      // 地面：22.5 * 0.01667 ≈ 0.375像素/帧（约0.2s归零）
      // 空中：15 * 0.01667 ≈ 0.25像素/帧（约0.3s归零）
      const decelForce = Math.sign(p.vx) * friction * 0.01667;
      p.vx -= decelForce;

      // 检查是否归零（防止反向）
      if (Math.sign(p.vx) !== Math.sign(p.vx - decelForce)) {
        p.vx = 0;
      }
    }

    // ===== 土狼时间判定 =====
    const timeSinceGround = now - p.lastOnGroundTime;
    p.coyoteAvailable = timeSinceGround < COYOTE_TIME && p.vy >= 0 && !p.wasOnGround;

    // ===== 日志输出：土狼时间状态 =====
    if (p.coyoteAvailable) {
      console.log(`[物理] ${p.id} 土狼时间激活 (离地时间: ${timeSinceGround}ms)`);
    }

    // ===== 跳跃系统（土狼时间 + 跳跃缓冲） =====
    const jumpBuffered = p.inputBuffer.jump.pressed && (now - p.inputBuffer.jump.timestamp) < JUMP_BUFFER_TIME;

    // ===== 日志输出：跳跃缓冲状态 =====
    if (jumpBuffered) {
      console.log(`[物理] ${p.id} 跳跃缓冲命中 (输入时间: ${p.inputBuffer.jump.timestamp}, 缓冲窗口: ${JUMP_BUFFER_TIME}ms)`);
    }

    if (jumpBuffered && (p.coyoteAvailable || (p.jumpsLeft > 0 && p.vy >= -1))) {
      // 计算跳跃力（长短按检测）
      const jumpDuration = p.jumpHeld ? Math.min(now - p.jumpStartTime, 200) : 50;
      const jumpForce = JUMP_FORCE_MIN + (JUMP_FORCE_MAX - JUMP_FORCE_MIN) * (jumpDuration / 200);

      // ===== 日志输出：跳跃执行 =====
      console.log(`[物理] ${p.id} 跳跃执行 => 段数: ${MAX_JUMPS - p.jumpsLeft + 1}, 力度: ${jumpForce.toFixed(2)}, 土狼: ${p.coyoteAvailable ? 'YES' : 'NO'}`);

      if (p.jumpsLeft === MAX_JUMPS) {
        p.vy = -jumpForce; // 一段跳
      } else {
        p.vy = -jumpForce * JUMP_DOUBLE_RATIO; // 二段跳85%力度
        p.vx = moveX * MOVE_SPEED_MAX * 0.8; // 空中变向
        console.log(`[物理] ${p.id} 二段跳空中变向 => vx: ${p.vx.toFixed(2)}`);
      }

      p.jumpsLeft--;
      p.jumpStartTime = now;
      p.inputBuffer.jump = { pressed: false, timestamp: 0 };
      p.lastOnGroundTime = now;
      p.coyoteAvailable = false;

      // 后摇取消攻击
      if (p.attackPhase === 'recovery' && p.canCancelAttack) {
        p.attackPhase = 'none';
        p.canCancelAttack = false;
        console.log(`[物理] ${p.id} 攻击后摇被跳跃取消`);
      }
    }

    // ===== 分段重力（上升轻，下落重） =====
    const isRising = p.vy < 0;
    const gravity = isRising ? GRAVITY_RISING : GRAVITY_FALLING;
    p.vy += gravity;
    if (p.vy > 22) p.vy = 22;

    // ===== 检测是否需要恢复碰撞（超过禁用时间） =====
    if (p.disabledPlatformId && now - p.dropStartTime >= DROP_PLATFORM_DISABLE_TIME) {
      p.disabledPlatformId = null; // 恢复碰撞
      console.log(`[物理] ${p.id} 平台碰撞恢复`);
    }

    // ===== 下跳输入缓冲检测（提前检测，碰撞后再触发） =====
    const dropBuffered = p.inputBuffer.drop.pressed && (now - p.inputBuffer.drop.timestamp) < INPUT_BUFFER_TIME;

    // ===== 位置积分 =====
    p.x += p.vx;
    p.y += p.vy;

    // ===== 碰撞：平台 =====
    let isOnGround = false;
    for (let i = 0; i < this.map.platforms.length; i++) {
      const plat = this.map.platforms[i];

      // ===== 下跳平台碰撞禁用检查 =====
      // 如果该平台被临时禁用，跳过碰撞检测
      if (p.disabledPlatformId === `plat_${i}`) {
        continue; // 跳过被禁用的平台
      }

      if (p.x + PLAYER_W / 2 > plat.x && p.x - PLAYER_W / 2 < plat.x + plat.w) {
        if (p.vy >= 0 && p.y + PLAYER_H >= plat.y && p.y + PLAYER_H <= plat.y + plat.h + p.vy + 2) {
          p.y = plat.y - PLAYER_H;
          p.vy = 0;
          isOnGround = true;
          p.jumpsLeft = MAX_JUMPS;
          p.lastOnGroundTime = now;
        }
      }
    }

    // 更新状态追踪
    p.wasOnGround = isOnGround;

    // ===== 下跳触发检测（碰撞后，使用正确的站立状态） =====
    // 下跳触发条件：输入缓冲命中 + 站立状态 + 无已禁用平台
    if (dropBuffered && isOnGround && !p.disabledPlatformId) {
      // 找到脚下站立的平台
      let standingPlatform: Platform | null = null;
      let standingPlatformIndex = -1;

      for (let i = 0; i < this.map.platforms.length; i++) {
        const plat = this.map.platforms[i];
        if (p.x + PLAYER_W / 2 > plat.x && p.x - PLAYER_W / 2 < plat.x + plat.w) {
          // 检测是否站在该平台上（角色底部接触平台顶部）
          if (Math.abs(p.y + PLAYER_H - plat.y) < 5) {
            standingPlatform = plat;
            standingPlatformIndex = i;
            break;
          }
        }
      }

      if (standingPlatform) {
        // 边界保护：最底层平台不可穿越
        if (DROP_BOTTOM_PLATFORM_PROTECTION && standingPlatform.y > this.map.mapHeight - 120) {
          console.log(`[物理] ${p.id} 下跳失败：底层平台不可穿越`);
        } else {
          // 尖刺保护：检测平台下方是否有尖刺
          let hasSpikeOnTop = false;
          if (DROP_SPIKE_PROTECTION) {
            for (const spike of this.map.spikes) {
              // 检测尖刺是否在平台下方（玩家会穿越到尖刺上）
              if (
                spike.y >= standingPlatform.y - spike.h - 5 &&
                spike.y <= standingPlatform.y + standingPlatform.h &&
                spike.x + spike.w > standingPlatform.x &&
                spike.x < standingPlatform.x + standingPlatform.w
              ) {
                hasSpikeOnTop = true;
                break;
              }
            }
          }

          if (hasSpikeOnTop) {
            console.log(`[物理] ${p.id} 下跳失败：尖刺区域不可穿越`);
          } else {
            // 执行下跳：临时禁用脚下平台碰撞
            p.disabledPlatformId = `plat_${standingPlatformIndex}`;
            p.dropStartTime = now;
            p.inputBuffer.drop = { pressed: false, timestamp: 0 }; // 清空输入缓冲

            console.log(`[物理] ${p.id} 下跳触发 => 禁用平台[${standingPlatformIndex}], 禁用时间: ${DROP_PLATFORM_DISABLE_TIME}ms`);
          }
        }
      }
    }

    // ===== 射击系统：更新扩散角度（每帧恢复） =====
    this.updateSpread(p, cfg, now);

    // ===== 射击系统：更新换弹状态 =====
    this.updateReload(p, now);

    // ===== 射击系统：处理射击输入 =====
    this.handleFireInput(p, cfg, now);

    // ===== 射击系统：更新武器冷却 =====
    this.updateWeaponCooldown(p, now);

    // 状态机
    if (!p.alive) p.state = 'dead';
    else if (p.vy < -0.5) p.state = 'jump';
    else if (p.vy > 0.5) p.state = 'fall';
    else if (Math.abs(p.vx) > 0.5) p.state = 'run';
    else p.state = p.ammoCooldown > cfg.cooldown * 0.6 ? 'attack' : 'idle';

    // 死亡判定：尖刺
    for (const s of this.map.spikes) {
      if (this.aabb(p.x - PLAYER_W / 2, p.y, PLAYER_W, PLAYER_H, s.x, s.y, s.w, s.h)) {
        if (now >= p.invincibleUntil) {
          this.killPlayer(null, p.id, 'spike');
          return;
        }
      }
    }

    // 死亡判定：虚空边界
    if (p.y > this.map.mapHeight + 100 || p.x < -60 || p.x > this.map.mapWidth + 60) {
      if (now >= p.invincibleUntil) {
        this.killPlayer(null, p.id, 'void');
        return;
      }
    }

    // 拾取武器（新增：弹药初始化）
    for (let i = this.weapons.length - 1; i >= 0; i--) {
      const w = this.weapons[i];
      if (this.aabb(p.x - PLAYER_W / 2, p.y, PLAYER_W, PLAYER_H, w.x - 16, w.y - 16, 32, 32)) {
        p.weapon = w.weapon;
        p.weaponAmmo = WEAPON_CONFIGS[w.weapon].ammo;

        // ===== 新增：初始化射击系统字段 =====
        const attackConfig = WEAPON_ATTACK_CONFIGS[w.weapon];
        if (attackConfig) {
          p.ammoInMagazine = attackConfig.magazineSize;
          p.totalAmmo = attackConfig.totalAmmo;
          p.isReloading = false;
          p.reloadStartTime = 0;
          p.spreadAngle = attackConfig.spreadBase;
          p.consecutiveShots = 0;
          p.isEmptyMag = attackConfig.magazineSize === 0;
          p.lastFireTime = 0;
          p.canFire = true;
          p.autoFireHeld = false;
        }

        this.weapons.splice(i, 1);
      }
    }
  }

  private handleAttack(p: PlayerRuntime, cfg: WeaponConfig, now: number) {
    p.lastAttackedAt = now;
    p.ammoCooldown = cfg.cooldown;
    p.state = 'attack';

    if (cfg.kind === 'melee') {
      // 近战：矩形判定框
      const reach = cfg.range;
      const ax = p.facing > 0 ? p.x + PLAYER_W / 2 : p.x - PLAYER_W / 2 - reach;
      const ay = p.y;
      for (const other of this.players.values()) {
        if (other.id === p.id || !other.alive) continue;
        if (now < other.invincibleUntil) continue;
        if (this.aabb(ax, ay, reach, PLAYER_H, other.x - PLAYER_W / 2, other.y, PLAYER_W, PLAYER_H)) {
          this.applyHit(p, other, cfg, now);
        }
      }
      // 消耗耐久
      if (p.weapon !== 'fist' && p.weaponAmmo > 0) {
        p.weaponAmmo--;
        if (p.weaponAmmo === 0) this.switchToFist(p);
      }
    } else if (cfg.kind === 'ranged') {
      const count = cfg.projectileCount ?? 1;
      const spread = cfg.spread ?? 0;
      for (let i = 0; i < count; i++) {
        const angleOffset = count > 1 ? (i - (count - 1) / 2) * spread : 0;
        const speed = cfg.range;
        const vx = p.facing * speed * Math.cos(angleOffset);
        const vy = speed * Math.sin(angleOffset);
        this.projectiles.push({
          id: 'proj_' + Math.random().toString(36).slice(2, 9),
          ownerId: p.id,
          x: p.x + p.facing * (PLAYER_W / 2 + 4),
          y: p.y + 12,
          vx,
          vy,
          weapon: p.weapon,
          life: 90,
        });
      }
      if (p.weaponAmmo > 0) {
        p.weaponAmmo--;
        if (p.weaponAmmo === 0) this.switchToFist(p);
      }
    } else if (cfg.kind === 'throw') {
      // 手雷：抛物线弹丸，命中或落地爆炸
      this.projectiles.push({
        id: 'grenade_' + Math.random().toString(36).slice(2, 9),
        ownerId: p.id,
        x: p.x + p.facing * (PLAYER_W / 2 + 4),
        y: p.y + 10,
        vx: p.facing * cfg.range,
        vy: -6,
        weapon: p.weapon,
        life: 120,
      });
      if (p.weaponAmmo > 0) {
        p.weaponAmmo--;
        if (p.weaponAmmo === 0) this.switchToFist(p);
      }
    }
  }

  private switchToFist(p: PlayerRuntime) {
    p.weapon = 'fist';
    p.weaponAmmo = -1;
  }

  private applyHit(attacker: PlayerRuntime, victim: PlayerRuntime, cfg: WeaponConfig, now: number) {
    // ===== 无敌帧判定（防止同一帧多次扣血） =====
    if (now - victim.lastHitTime < HEALTH_CONFIG.invincibleFrameDuration) {
      return; // 无敌帧内，不扣血
    }

    // ===== 计算伤害（使用新的血量配置） =====
    const damage = cfg.damage;

    // ===== 扣血逻辑 =====
    victim.hp -= damage;
    victim.lastHitTime = now;
    victim.hitFlashUntil = now + HEALTH_CONFIG.healthBar.lowThreshold; // 闪白效果

    // ===== 统计伤害 =====
    attacker.damageDealt += damage;
    victim.damageReceived += damage;

    // ===== 击退效果 =====
    const dir = attacker.facing;
    const knockbackMultiplier = cfg.type === 'hammer' ? 0.25 : 0.15;
    victim.vx = dir * cfg.knockback * knockbackMultiplier;
    victim.vy = -Math.abs(cfg.knockback) * 0.3;

    // ===== 触发视觉反馈事件（命中特效） =====
    this.visualEvents.push({
      type: 'hit',
      x: victim.x,
      y: victim.y,
      weapon: cfg.type,
      timestamp: now,
    });

    // ===== 血量归零判定死亡 =====
    if (victim.hp <= 0) {
      victim.hp = 0;
      this.killPlayer(attacker.id, victim.id, cfg.type);
    } else {
      // ===== 受击状态切换（新增动画系统） =====
      victim.state = 'hit';
      victim.animState = 'hit';
      victim.animTimestamp = now;
    }
  }

  private updateProjectiles(now: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const cfg = WEAPON_CONFIGS[pr.weapon];
      const attackConfig = WEAPON_ATTACK_CONFIGS[pr.weapon];

      // ===== 榴弹发射器：物理弹道（抛物线） =====
      if (pr.weapon === 'launcher' || pr.weapon === 'grenade') {
        const grenadeGravity = attackConfig?.grenadeGravity || 0.6;
        pr.vy += GRAVITY_FALLING * grenadeGravity; // 榴弹重力
        pr.x += pr.vx;
        pr.y += pr.vy;
        pr.life--;

        // 碰撞检测：落地或撞墙 -> 爆炸
        let landed = false;
        for (const plat of this.map.platforms) {
          if (pr.x > plat.x && pr.x < plat.x + plat.w && pr.y + 8 >= plat.y && pr.y + 8 <= plat.y + plat.h + pr.vy + 4) {
            landed = true;
            break;
          }
        }
        if (landed || pr.life <= 0) {
          this.explodeLauncher(pr);
          this.projectiles.splice(i, 1);
          continue;
        }
      } else {
        // ===== 其他弹丸：直线飞行 =====
        pr.x += pr.vx;
        pr.y += pr.vy;
        pr.life--;
      }

      // ===== 命中判定（服务端权威） =====
      let hit = false;
      for (const target of this.players.values()) {
        if (target.id === pr.ownerId || !target.alive) continue;
        if (now < target.invincibleUntil) continue;

        // 碰撞检测
        if (this.aabb(pr.x - 4, pr.y - 4, 8, 8, target.x - PLAYER_W / 2, target.y, PLAYER_W, PLAYER_H)) {
          const owner = this.players.get(pr.ownerId);
          if (owner && attackConfig) {
            // ===== 计算距离（用于伤害衰减） =====
            const distance = Math.hypot(target.x - pr.x, target.y - pr.y);

            // ===== 应用伤害衰减 =====
            const baseDamage = attackConfig.damage;
            const finalDamage = this.applyDamageFalloff(baseDamage, distance, attackConfig);

            // ===== 使用applyHit实现扣血逻辑 =====
            // 临时修改cfg.damage为衰减后的伤害
            const originalDamage = cfg.damage;
            cfg.damage = finalDamage;
            this.applyHit(owner, target, cfg, now);
            cfg.damage = originalDamage; // 恢复原始伤害

            console.log(`[命中] ${pr.weapon} 命中 ${target.id} => 距离: ${distance.toFixed(1)}, 伤害: ${finalDamage} (原始: ${baseDamage})`);
          }
          hit = true;
          break;
        }
      }

      // 普通弹丸命中后消失（榴弹除外）
      if (hit && pr.weapon !== 'launcher' && pr.weapon !== 'grenade') {
        this.projectiles.splice(i, 1);
        continue;
      }

      // 出界或过期
      if (pr.life <= 0 || pr.x < -50 || pr.x > this.map.mapWidth + 50 || pr.y > this.map.mapHeight + 50) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  /** 榴弹爆炸（新增：launcher专用） */
  private explodeLauncher(pr: Projectile) {
    const attackConfig = WEAPON_ATTACK_CONFIGS['launcher'] || WEAPON_ATTACK_CONFIGS['grenade'];
    if (!attackConfig) return;

    const radius = attackConfig.explosionRadius || 120;
    const centerDamage = attackConfig.explosionCenterDamage || 50;
    const edgeDamage = attackConfig.explosionEdgeDamage || 20;
    const now = Date.now();
    const owner = this.players.get(pr.ownerId);

    // ===== 触发爆炸特效事件 =====
    this.visualEvents.push({
      type: 'explosion',
      x: pr.x,
      y: pr.y,
      weapon: pr.weapon,
      timestamp: now,
    });

    // ===== 范围伤害判定 =====
    for (const target of this.players.values()) {
      if (!target.alive || now < target.invincibleUntil) continue;
      if (!owner) continue;

      // 无敌帧判定
      if (now - target.lastHitTime < HEALTH_CONFIG.invincibleFrameDuration) {
        continue;
      }

      const dx = target.x - pr.x;
      const dy = target.y + PLAYER_H / 2 - pr.y;
      const dist = Math.hypot(dx, dy);

      if (dist < radius) {
        // ===== 距离伤害计算 =====
        const damageRatio = 1 - (dist / radius); // 0（边缘）到1（中心）
        const damage = Math.round(edgeDamage + (centerDamage - edgeDamage) * damageRatio);

        // ===== 扣血逻辑 =====
        target.hp -= damage;
        target.lastHitTime = now;
        target.hitFlashUntil = now + HEALTH_CONFIG.healthBar.lowThreshold;

        // ===== 伤害统计 =====
        owner.damageDealt += damage;
        target.damageReceived += damage;

        // ===== 击退效果 =====
        const knockbackForce = damageRatio * attackConfig.knockback;
        target.vx = Math.sign(dx || 1) * knockbackForce * 0.5;
        target.vy = -knockbackForce * 0.7;

        console.log(`[爆炸] ${pr.weapon} 爆炸命中 ${target.id} => 距离: ${dist.toFixed(1)}, 伤害: ${damage}, 击退: ${knockbackForce.toFixed(1)}`);

        // ===== 血量归零判定死亡 =====
        if (target.hp <= 0) {
          target.hp = 0;
          this.killPlayer(pr.ownerId, target.id, pr.weapon);
        } else {
          target.state = 'hit';
          target.animState = 'hit';
          target.animTimestamp = now;
        }
      }
    }
  }

  private explodeGrenade(pr: Projectile) {
    // ===== 使用配置的爆炸半径 =====
    const radius = WEAPON_DAMAGE_CONFIG.grenade.explosionRadius; // 120
    const now = Date.now();
    const owner = this.players.get(pr.ownerId);

    // ===== 触发爆炸特效事件 =====
    this.visualEvents.push({
      type: 'explosion',
      x: pr.x,
      y: pr.y,
      weapon: 'grenade',
      timestamp: now,
    });

    for (const target of this.players.values()) {
      if (!target.alive || now < target.invincibleUntil) continue;
      if (!owner) continue;

      // ===== 无敌帧判定 =====
      if (now - target.lastHitTime < HEALTH_CONFIG.invincibleFrameDuration) {
        continue;
      }

      const dx = target.x - pr.x;
      const dy = target.y + PLAYER_H / 2 - pr.y;
      const dist = Math.hypot(dx, dy);

      if (dist < radius) {
        // ===== 距离伤害计算：中心60点，边缘20点 =====
        const centerDamage = WEAPON_DAMAGE_CONFIG.grenade.centerDamage; // 60
        const edgeDamage = WEAPON_DAMAGE_CONFIG.grenade.edgeDamage; // 20
        const damageRatio = 1 - (dist / radius); // 0（边缘）到1（中心）
        const damage = Math.round(edgeDamage + (centerDamage - edgeDamage) * damageRatio);

        // ===== 扣血逻辑 =====
        target.hp -= damage;
        target.lastHitTime = now;
        target.hitFlashUntil = now + HEALTH_CONFIG.healthBar.lowThreshold;

        // ===== 伤害统计 =====
        owner.damageDealt += damage;
        target.damageReceived += damage;

        // ===== 击退效果（距离越近击退越强） =====
        const knockbackForce = (1 - dist / radius) * WEAPON_DAMAGE_CONFIG.grenade.knockback;
        target.vx = Math.sign(dx || 1) * knockbackForce;
        target.vy = -knockbackForce * 0.7;

        // ===== 血量归零判定死亡 =====
        if (target.hp <= 0) {
          target.hp = 0;
          this.killPlayer(pr.ownerId, target.id, 'grenade');
        } else {
          target.state = 'hit';
          target.animState = 'hit';
          target.animTimestamp = now;
        }
      }
    }
  }

  private killPlayer(killerId: string | null, victimId: string, weapon: string) {
    const v = this.players.get(victimId);
    if (!v || !v.alive) return;

    // ===== 触发击杀特效事件 =====
    this.visualEvents.push({
      type: 'kill',
      x: v.x,
      y: v.y,
      weapon: weapon as WeaponType,
      victimColor: v.color,
      timestamp: Date.now(),
    });

    v.alive = false;
    v.state = 'dead';
    v.respawnAt = Date.now() + GAME_CONFIG.respawnDelay;

    // ===== 死亡动画状态（新增） =====
    v.animState = 'dead_fall';
    v.animTimestamp = Date.now();

    this.deathCounts.set(victimId, (this.deathCounts.get(victimId) ?? 0) + 1);
    if (killerId && killerId !== victimId) {
      this.killCounts.set(killerId, (this.killCounts.get(killerId) ?? 0) + 1);
    }
    this.callbacks.onKill(killerId, victimId, weapon);
  }

  private respawn(p: PlayerRuntime, now: number) {
    const platform = this.pickSpawnPlatform();
    p.x = platform.x + platform.w / 2;
    p.y = platform.y - PLAYER_H - 2;
    p.vx = 0;
    p.vy = 0;
    p.alive = true;
    p.state = 'idle';
    p.weapon = 'fist';
    p.weaponAmmo = -1;
    p.ammoCooldown = 0;
    p.jumpsLeft = MAX_JUMPS;
    p.invincibleUntil = now + GAME_CONFIG.invincibleDuration;

    // ===== 血量回满（新增） =====
    p.hp = HEALTH_CONFIG.maxHealth;
    p.lastHitTime = 0;

    // ===== 动画状态重置（新增） =====
    p.animState = 'idle';
    p.animTransition = 0;
    p.animTimestamp = now;

    // ===== 射击系统重置（新增） =====
    const attackConfig = WEAPON_ATTACK_CONFIGS['fist'] || WEAPON_ATTACK_CONFIGS['fist'];
    if (attackConfig) {
      p.ammoInMagazine = attackConfig.magazineSize || -1;
      p.totalAmmo = attackConfig.totalAmmo || -1;
      p.isReloading = false;
      p.reloadStartTime = 0;
      p.spreadAngle = attackConfig.spreadBase || 0;
      p.consecutiveShots = 0;
      p.isEmptyMag = false;
      p.lastFireTime = 0;
      p.canFire = true;
      p.autoFireHeld = false;
    } else {
      // 兜底初始化
      p.ammoInMagazine = -1;
      p.totalAmmo = -1;
      p.isReloading = false;
      p.reloadStartTime = 0;
      p.spreadAngle = 0;
      p.consecutiveShots = 0;
      p.isEmptyMag = false;
      p.lastFireTime = 0;
      p.canFire = true;
      p.autoFireHeld = false;
    }
  }

  // ===== 新增：射击系统核心方法 =====

  /** 更新扩散角度（每帧恢复） */
  private updateSpread(p: PlayerRuntime, cfg: WeaponConfig, now: number) {
    const attackConfig = WEAPON_ATTACK_CONFIGS[p.weapon];

    // 近战武器无扩散
    if (!attackConfig || cfg.kind === 'melee') return;

    // 恢复扩散角度
    const recoveryRate = attackConfig.spreadRecoveryRate;
    const baseSpread = attackConfig.spreadBase;

    // 如果距离上次射击超过一定时间，开始恢复扩散
    if (now - p.lastFireTime > 100) {
      p.spreadAngle = Math.max(baseSpread, p.spreadAngle - recoveryRate * 16.67);
      if (p.spreadAngle <= baseSpread) {
        p.consecutiveShots = 0; // 重置连续射击计数
      }
    }
  }

  /** 更新换弹状态 */
  private updateReload(p: PlayerRuntime, now: number) {
    if (!p.isReloading) return;

    const attackConfig = WEAPON_ATTACK_CONFIGS[p.weapon];
    if (!attackConfig) return;

    const reloadTime = p.isEmptyMag ? (attackConfig.emptyReloadTime || attackConfig.reloadTime) : attackConfig.reloadTime;
    const elapsed = now - p.reloadStartTime;

    if (elapsed >= reloadTime) {
      // 换弹完成
      p.isReloading = false;
      p.ammoInMagazine = Math.min(attackConfig.magazineSize, p.totalAmmo);
      p.totalAmmo -= p.ammoInMagazine;
      p.isEmptyMag = p.ammoInMagazine === 0;
      p.reloadStartTime = 0;
      p.canFire = true;

      console.log(`[换弹] ${p.id} 换弹完成 => 弹匣: ${p.ammoInMagazine}, 储备: ${p.totalAmmo}`);
    }
  }

  /** 处理射击输入 */
  private handleFireInput(p: PlayerRuntime, cfg: WeaponConfig, now: number) {
    const attackConfig = WEAPON_ATTACK_CONFIGS[p.weapon];

    // 近战武器使用原有逻辑
    if (!attackConfig || cfg.kind === 'melee') {
      if (p.input.attack && p.ammoCooldown <= 0) {
        this.handleAttack(p, cfg, now);
        p.input.attack = false;
      }
      return;
    }

    // ===== 射击系统：根据射击模式处理输入 =====
    const fireMode = attackConfig.fireMode;

    // 检查是否可以射击
    if (p.isReloading || p.ammoInMagazine <= 0) {
      // 空仓提示：触发空仓反馈（预留）
      if (p.input.attack && p.ammoInMagazine <= 0 && !p.isReloading) {
        this.triggerEmptyMagFeedback(p, now);
      }
      return;
    }

    // 检查射击间隔
    if (now - p.lastFireTime < attackConfig.fireInterval) {
      return;
    }

    switch (fireMode) {
      case 'semi': // 半自动：点击一次发射一发
        if (p.input.attack && p.canFire) {
          this.shootBullet(p, attackConfig, now);
          p.canFire = false; // 阻止连射
        }
        if (!p.input.attack) {
          p.canFire = true; // 松开按键后允许再次射击
        }
        break;

      case 'auto': // 全自动：按住持续射击
        if (p.input.attack) {
          this.shootBullet(p, attackConfig, now);
          p.autoFireHeld = true;
        } else {
          p.autoFireHeld = false;
        }
        break;

      case 'pump': // 泵动式：射击后有强制间隔
        if (p.input.attack && p.canFire && now - p.lastFireTime >= attackConfig.fireInterval) {
          this.shootBullet(p, attackConfig, now);
          p.canFire = false; // 泵动间隔期间不可射击
          // 泵动间隔结束后恢复
          setTimeout(() => {
            p.canFire = true;
          }, attackConfig.fireInterval);
        }
        break;

      case 'bolt': // 栓动式：射击后有长间隔
        if (p.input.attack && p.canFire && now - p.lastFireTime >= attackConfig.fireInterval) {
          this.shootBullet(p, attackConfig, now);
          p.canFire = false; // 栓动间隔期间不可射击
          // 栓动间隔结束后恢复
          setTimeout(() => {
            p.canFire = true;
          }, attackConfig.fireInterval);
        }
        break;
    }

    // 自动换弹：弹匣打光后自动触发换弹
    if (p.ammoInMagazine <= 0 && p.totalAmmo > 0 && !p.isReloading) {
      this.reloadWeapon(p, now);
    }
  }

  /** 生成弹丸（核心射击方法） */
  private shootBullet(p: PlayerRuntime, attackConfig: WeaponAttackConfig, now: number) {
    p.lastFireTime = now;
    p.ammoInMagazine--;
    p.weaponAmmo = p.ammoInMagazine; // 同步旧字段
    p.isEmptyMag = p.ammoInMagazine === 0;
    p.consecutiveShots++;

    // 更新扩散角度（连续射击增加扩散）
    const spreadIncrement = attackConfig.spreadIncrement;
    const maxSpread = attackConfig.spreadMax;
    p.spreadAngle = Math.min(maxSpread, p.spreadAngle + spreadIncrement);

    // 后坐力效果（视觉+物理）
    const recoilV = attackConfig.recoilVertical;
    const recoilH = attackConfig.recoilHorizontal;
    p.vx -= p.facing * recoilH * 0.3;
    p.vy -= recoilV * 0.2;

    console.log(`[射击] ${p.id} 发射 ${p.weapon} => 弹匣: ${p.ammoInMagazine}, 扩散: ${p.spreadAngle.toFixed(3)}, 后坐力: (${recoilH.toFixed(2)}, ${recoilV.toFixed(2)})`);

    // 根据武器类型生成弹丸
    if (p.weapon === 'launcher') {
      // 榴弹发射器：抛物线弹道
      this.projectiles.push({
        id: 'grenade_' + Math.random().toString(36).slice(2, 9),
        ownerId: p.id,
        x: p.x + p.facing * (PLAYER_W / 2 + 4),
        y: p.y + 10,
        vx: p.facing * attackConfig.bulletSpeed,
        vy: -5, // 抛物线初速度向上
        weapon: p.weapon,
        life: 150, // 榴弹存活时间较长
      });
    } else if (p.weapon === 'shotgun') {
      // 霰弹枪：多弹丸散射
      const bulletCount = attackConfig.bulletCount || 8;
      const bulletSpread = attackConfig.bulletSpread || 0.35;
      const speed = attackConfig.bulletSpeed;

      for (let i = 0; i < bulletCount; i++) {
        // 扇形扩散：从中心向两侧扩散
        const angleOffset = (i - (bulletCount - 1) / 2) * bulletSpread / (bulletCount - 1);
        const vx = p.facing * speed * Math.cos(angleOffset);
        const vy = speed * Math.sin(angleOffset);

        this.projectiles.push({
          id: 'shot_' + Math.random().toString(36).slice(2, 9),
          ownerId: p.id,
          x: p.x + p.facing * (PLAYER_W / 2 + 4),
          y: p.y + 12,
          vx,
          vy,
          weapon: p.weapon,
          life: 60, // 霰弹存活时间较短
        });
      }
    } else {
      // 其他枪械：直线弹道（带扩散）
      const speed = attackConfig.bulletSpeed;
      const spreadAngle = p.spreadAngle;
      const randomSpread = (Math.random() - 0.5) * spreadAngle * 2;

      const vx = p.facing * speed * Math.cos(randomSpread);
      const vy = speed * Math.sin(randomSpread);

      this.projectiles.push({
        id: 'bullet_' + Math.random().toString(36).slice(2, 9),
        ownerId: p.id,
        x: p.x + p.facing * (PLAYER_W / 2 + 4),
        y: p.y + 12,
        vx,
        vy,
        weapon: p.weapon,
        life: 90,
      });
    }

    // 触发视觉反馈事件（枪火特效）
    this.visualEvents.push({
      type: 'hit',
      x: p.x + p.facing * (PLAYER_W / 2 + 4),
      y: p.y + 12,
      weapon: p.weapon,
      timestamp: now,
    });
  }

  /** 换弹方法（公共接口，供客户端调用） */
  reloadWeapon(p: PlayerRuntime, now: number) {
    if (p.isReloading) return;
    if (p.weapon === 'fist') return; // 拳头无换弹

    const attackConfig = WEAPON_ATTACK_CONFIGS[p.weapon];
    if (!attackConfig || attackConfig.magazineSize === -1) return;

    // 检查是否有储备弹药
    if (p.totalAmmo <= 0) {
      console.log(`[换弹] ${p.id} 无储备弹药，无法换弹`);
      return;
    }

    // 检查弹匣是否已满
    if (p.ammoInMagazine >= attackConfig.magazineSize) {
      console.log(`[换弹] ${p.id} 弹匣已满，无需换弹`);
      return;
    }

    p.isReloading = true;
    p.reloadStartTime = now;
    p.isEmptyMag = p.ammoInMagazine === 0;
    p.canFire = false;

    console.log(`[换弹] ${p.id} 开始换弹 => 空仓: ${p.isEmptyMag}, 换弹时长: ${p.isEmptyMag ? attackConfig.emptyReloadTime : attackConfig.reloadTime}ms`);
  }

  /** 换弹方法（通过玩家ID调用） */
  reloadWeaponById(playerId: string) {
    const p = this.players.get(playerId);
    if (!p) return;
    this.reloadWeapon(p, Date.now());
  }

  /** 空仓提示反馈 */
  private triggerEmptyMagFeedback(p: PlayerRuntime, now: number) {
    console.log(`[空仓] ${p.id} 弹匣空，点击射击无反应`);

    // 预留：空仓音效
    if (EMPTY_MAG_CONFIG.soundEnabled) {
      // TODO: 播放空仓音效
    }

    // 视觉反馈：轻微卡壳动画（预留）
    p.animState = 'hit';
    p.animTimestamp = now;

    // 自动换弹延迟后触发
    setTimeout(() => {
      if (!p.isReloading && p.ammoInMagazine <= 0 && p.totalAmmo > 0) {
        this.reloadWeapon(p, Date.now());
      }
    }, EMPTY_MAG_CONFIG.autoReloadDelay);
  }

  /** 更新武器冷却 */
  private updateWeaponCooldown(p: PlayerRuntime, now: number) {
    // 冷却递减（兼容旧系统）
    if (p.ammoCooldown > 0) {
      p.ammoCooldown = Math.max(0, p.ammoCooldown - 16.67);
    }
  }

  /** 计算伤害衰减 */
  private applyDamageFalloff(damage: number, distance: number, attackConfig: WeaponAttackConfig): number {
    if (!attackConfig.hasDamageFalloff) return damage;

    if (distance <= attackConfig.noFalloffDistance) {
      return damage;
    }

    if (distance >= attackConfig.maxFalloffDistance) {
      return Math.round(damage * attackConfig.damageMinRatio);
    }

    // 线性衰减
    const ratio = 1 - (distance - attackConfig.noFalloffDistance) / (attackConfig.maxFalloffDistance - attackConfig.noFalloffDistance);
    const minRatio = attackConfig.damageMinRatio;
    const finalRatio = minRatio + ratio * (1 - minRatio);
    return Math.round(damage * finalRatio);
  }

  private spawnWeapons(now: number) {
    const count = 1 + Math.floor(this.rng.next() * 2); // 1-2 把
    const spawns = [...this.map.weaponSpawns].sort(() => this.rng.next() - 0.5);
    for (let i = 0; i < Math.min(count, spawns.length); i++) {
      const s = spawns[i];
      this.weapons.push({
        id: 'w_' + now + '_' + i,
        x: s.x,
        y: s.y,
        weapon: randomWeaponType(this.rng),
        spawnedAt: now,
      });
    }
  }

  private endGame() {
    if (this.ended) return;
    this.ended = true;
    const rankings: PlayerRank[] = [];
    for (const [id, kills] of this.killCounts) {
      const meta = this.playerMeta.get(id);
      const player = this.players.get(id);

      rankings.push({
        playerId: id,
        nickname: meta?.nickname ?? '玩家',
        color: meta?.color ?? '#FFFFFF',
        kills,
        deaths: this.deathCounts.get(id) ?? 0,
        rank: 0,
        isMVP: false,

        // ===== 伤害统计（新增） =====
        damageDealt: player?.damageDealt ?? 0,
        damageReceived: player?.damageReceived ?? 0,
      });
    }
    rankings.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    rankings.forEach((r, i) => {
      r.rank = i + 1;
      r.isMVP = i === 0 && r.kills > 0;
    });
    this.callbacks.onGameOver(rankings);
  }

  setPaused(paused: boolean) {
    this.paused = paused;
  }

  isEnded() {
    return this.ended;
  }

  // ---------- 状态序列化 ----------

  getState(): GameState {
    const now = Date.now();
    const remaining = Math.max(0, this.endTime - now);

    // ===== 返回当前帧的视觉事件，并在下一帧清空（避免重复触发） =====
    const currentEvents = [...this.visualEvents];
    this.visualEvents = []; // 清空事件池

    return {
      time: remaining,
      players: Array.from(this.players.values()).map((p) => ({
        id: p.id,
        x: p.x,
        y: p.y,
        vx: p.vx,
        vy: p.vy,
        facing: p.facing,
        color: p.color,
        nickname: p.nickname,
        alive: p.alive,
        invincibleUntil: p.invincibleUntil,
        weapon: p.weapon,
        weaponAmmo: p.weaponAmmo,
        ammoCooldown: p.ammoCooldown,
        state: p.state,
        jumpsLeft: p.jumpsLeft,

        // ===== 血量系统字段 =====
        hp: p.hp,
        maxHp: p.maxHp,
        lastHitTime: p.lastHitTime,
        damageDealt: p.damageDealt,
        damageReceived: p.damageReceived,

        // ===== 皮肤系统字段（关键） =====
        skinId: p.skinId, // 修复：同步skinId字段

        // ===== 动画系统字段 =====
        animState: p.animState,
        animTransition: p.animTransition,
        animTimestamp: p.animTimestamp,

        // ===== 射击系统字段（新增） =====
        ammoInMagazine: p.ammoInMagazine,
        totalAmmo: p.totalAmmo,
        isReloading: p.isReloading,
        reloadStartTime: p.reloadStartTime,
        spreadAngle: p.spreadAngle,
        consecutiveShots: p.consecutiveShots,
        isEmptyMag: p.isEmptyMag,
        lastFireTime: p.lastFireTime,
      })),
      projectiles: this.projectiles,
      weapons: this.weapons,
      platforms: this.map.platforms,
      spikes: this.map.spikes,
      mapWidth: this.map.mapWidth,
      mapHeight: this.map.mapHeight,
      paused: this.paused,
      visualEvents: currentEvents,
    };
  }

  // ---------- 结算 ----------

  private aabb(
    ax: number, ay: number, aw: number, ah: number,
    bx: number, by: number, bw: number, bh: number,
  ): boolean {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }
}
