/**
 * 火柴人派对乱斗 - 共享类型定义
 * PC端、移动端、服务端共用，确保消息协议一致
 */

// ============ 玩家与房间 ============

/** 角色可选颜色 */
export type PlayerColor =
  | '#FF4D4D' // 红
  | '#FF9F1C' // 橙
  | '#FFD23F' // 黄
  | '#3DDC84' // 绿
  | '#00C2CB' // 青
  | '#3A86FF' // 蓝
  | '#9B5DE5' // 紫
  | '#FFFFFF'; // 白

export const PLAYER_COLORS: PlayerColor[] = [
  '#FF4D4D',
  '#FF9F1C',
  '#FFD23F',
  '#3DDC84',
  '#00C2CB',
  '#3A86FF',
  '#9B5DE5',
  '#FFFFFF',
];

/** 玩家信息 */
export interface Player {
  id: string;
  nickname: string;
  color: PlayerColor;
  skinId?: string; // 皮肤ID（可选，默认免费皮肤）
  ready: boolean;
  isHost: boolean;
  score: number;
  kills: number;
  deaths: number;
  online: boolean;
}

/** 房间状态 */
export type RoomPhase = 'waiting' | 'playing' | 'ended';

export interface Room {
  roomCode: string;
  hostId: string;
  players: Player[];
  maxPlayers: number;
  phase: RoomPhase;
  createdAt: number;
  hostToken?: string; // 房主凭证（服务端内部使用，不广播给客户端）
}

// ============ 消息协议 ============

/** 客户端 -> 服务端 消息 */
export type ClientToServerMessage =
  | { type: 'create_room'; maxPlayers?: number }
  | { type: 'join_room'; roomCode: string; nickname: string; hostToken?: string }
  | { type: 'leave_room' }
  | { type: 'player_ready'; ready: boolean }
  | { type: 'select_color'; color: PlayerColor }
  | { type: 'select_skin'; skinId: string } // 新增：选择皮肤
  | { type: 'set_nickname'; nickname: string }
  | { type: 'start_game' }
  | { type: 'kick_player'; playerId: string }
  | { type: 'player_input'; input: PlayerInput }
  | { type: 'pause_game'; paused: boolean }
  | { type: 'restart_game' }
  | { type: 'back_to_room' }
  | { type: 'local_player_leave'; playerId: string }; // 新增：本地玩家退出

/** 服务端 -> 客户端 消息 */
export type ServerToClientMessage =
  | { type: 'room_created'; roomCode: string; hostToken: string }
  | { type: 'join_success'; roomCode: string; playerId: string; room: Room; isHost: boolean }
  | { type: 'join_failed'; reason: string }
  | { type: 'room_update'; room: Room }
  | { type: 'game_started'; mapSeed: number; playerIds: string[] }
  | { type: 'game_state'; state: GameState }
  | { type: 'kill_event'; killerId: string | null; victimId: string; weapon: string }
  | { type: 'game_over'; rankings: PlayerRank[] }
  | { type: 'game_paused'; paused: boolean }
  | { type: 'error'; message: string }
  | { type: 'host_disconnected' };

// ============ 游戏状态 ============

/** 玩家操作输入（移动端 -> 房主端） */
export interface PlayerInput {
  moveX: number; // -1 / 0 / 1
  jump: boolean; // 本次是否按下跳跃（边沿触发）
  attack: boolean; // 本次是否按下攻击
  drop: boolean; // 本次是否按下下跳（边沿触发，向下穿越平台）
}

/** 游戏内角色状态 */
export interface PlayerState {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  color: PlayerColor;
  nickname: string;
  alive: boolean;
  invincibleUntil: number; // 无敌结束时间戳
  weapon: WeaponType;
  weaponAmmo: number; // 弹药/耐久（兼容旧字段）
  ammoCooldown: number; // 攻击冷却剩余
  state: 'idle' | 'run' | 'jump' | 'fall' | 'attack' | 'hit' | 'dead';
  jumpsLeft: number; // 剩余跳跃次数（二段跳）

  // ===== 血量系统新增字段 =====
  /** 当前血量（0-maxHealth） */
  hp: number;
  /** 最大血量（默认100） */
  maxHp: number;
  /** 上次受击时间戳（用于无敌帧判定） */
  lastHitTime: number;
  /** 本局造成总伤害（结算统计） */
  damageDealt: number;
  /** 本局受到总伤害（结算统计） */
  damageReceived: number;

  // ===== 皮肤系统新增字段 =====
  /** 皮肤ID（默认为免费皮肤） */
  skinId: string;

  // ===== 动画系统新增字段 =====
  /** 动画状态（扩展版） */
  animState?: 'idle' | 'run' | 'jump_rise' | 'jump_fall' | 'land' | 'attack_windup' | 'attack_hit' | 'attack_recovery' | 'hit' | 'dead_fall' | 'dead_dissolve';
  /** 动画过渡进度（0-1） */
  animTransition?: number;
  /** 动画时间戳（用于状态切换） */
  animTimestamp?: number;

  // ===== 新增：射击系统字段 =====
  /** 当前弹匣弹药 */
  ammoInMagazine?: number;
  /** 是否正在换弹 */
  isReloading?: boolean;
  /** 换弹开始时间戳 */
  reloadStartTime?: number;
  /** 当前扩散角度（弧度） */
  spreadAngle?: number;
  /** 连续射击次数 */
  consecutiveShots?: number;
  /** 总储备弹药 */
  totalAmmo?: number;
  /** 是否为空仓状态 */
  isEmptyMag?: boolean;
  /** 上次射击时间戳 */
  lastFireTime?: number;
}

/** 子弹/弹丸 */
export interface Projectile {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  weapon: WeaponType;
  life: number; // 剩余存在帧
}

/** 掉落武器 */
export interface WeaponPickup {
  id: string;
  x: number;
  y: number;
  weapon: WeaponType;
  spawnedAt: number;
}

/** 平台 */
export interface Platform {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 尖刺陷阱 */
export interface Spike {
  x: number;
  y: number;
  w: number;
  h: number;
  side: 'bottom' | 'left' | 'right' | 'top';
}

/** 视觉反馈事件（用于触发特效） */
export interface VisualEvent {
  type: 'hit' | 'kill' | 'explosion';
  x: number;
  y: number;
  weapon: WeaponType;
  victimColor?: PlayerColor;
  timestamp: number;
}

/** 完整游戏状态（房主端 -> 所有端） */
export interface GameState {
  time: number; // 剩余时间 ms
  players: PlayerState[];
  projectiles: Projectile[];
  weapons: WeaponPickup[];
  platforms: Platform[];
  spikes: Spike[];
  mapWidth: number;
  mapHeight: number;
  paused: boolean;
  visualEvents: VisualEvent[]; // 视觉反馈事件（新增）
}

/** 武器类型 */
export type WeaponType =
  | 'fist'
  | 'sword'
  | 'hammer'
  | 'pistol'
  | 'shotgun'
  | 'grenade'
  | 'smg'        // 新增：冲锋枪
  | 'rifle'      // 新增：突击步枪
  | 'sniper'     // 新增：狙击枪
  | 'launcher';  // 新增：榴弹发射器（替代grenade）

/** 武器配置 */
export interface WeaponConfig {
  type: WeaponType;
  name: string;
  kind: 'melee' | 'ranged' | 'throw';
  damage: number;
  ammo: number; // -1 表示无限
  range: number; // 近战判定范围 或 子弹速度
  cooldown: number; // 攻击冷却 ms
  knockback: number;
  projectileCount?: number; // 霰弹枪散射
  spread?: number; // 散射角度

  // ===== 新增：射击系统字段 =====
  /** 射击模式 */
  fireMode?: 'semi' | 'auto' | 'pump' | 'bolt';
  /** 弹匣容量 */
  magazineSize?: number;
  /** 换弹时长（毫秒） */
  reloadTime?: number;
  /** 空仓换弹时长（毫秒） */
  emptyReloadTime?: number;
  /** 垂直后坐力 */
  recoilVertical?: number;
  /** 水平后坐力 */
  recoilHorizontal?: number;
  /** 后坐力恢复速度 */
  recoilRecoveryRate?: number;
  /** 基础扩散角度 */
  spreadBase?: number;
  /** 最大扩散角度 */
  spreadMax?: number;
  /** 扩散增量 */
  spreadIncrement?: number;
  /** 扩散恢复速度 */
  spreadRecoveryRate?: number;
  /** 弹丸扩散角度（霰弹枪扇形） */
  bulletSpread?: number;
  /** 射击间隔（毫秒） */
  fireInterval?: number;
}

export const WEAPON_CONFIGS: Record<WeaponType, WeaponConfig> = {
  fist: {
    type: 'fist',
    name: '拳头',
    kind: 'melee',
    damage: 10,
    ammo: -1,
    range: 42,
    cooldown: 360,
    knockback: 4,
  },
  sword: {
    type: 'sword',
    name: '短剑',
    kind: 'melee',
    damage: 20,
    ammo: 15,
    range: 64,
    cooldown: 260,
    knockback: 6,
  },
  hammer: {
    type: 'hammer',
    name: '战锤',
    kind: 'melee',
    damage: 40,
    ammo: 8,
    range: 70,
    cooldown: 560,
    knockback: 16,
  },
  pistol: {
    type: 'pistol',
    name: '手枪',
    kind: 'ranged',
    damage: 15,
    ammo: 12,
    range: 14,
    cooldown: 380,
    knockback: 4,
    // ===== 新增：射击系统参数 =====
    fireMode: 'semi',
    magazineSize: 12,
    reloadTime: 1200,
    recoilVertical: 0.5,
    recoilHorizontal: 0.1,
    recoilRecoveryRate: 0.002,
    spreadBase: 0,
    spreadMax: 0.05,
    spreadIncrement: 0.01,
    spreadRecoveryRate: 0.003,
    fireInterval: 250,
  },
  shotgun: {
    type: 'shotgun',
    name: '霰弹枪',
    kind: 'ranged',
    damage: 10, // 单颗弹丸伤害10点
    ammo: 6,
    range: 11,
    cooldown: 720,
    knockback: 8,
    projectileCount: 8, // 改为8颗弹丸
    spread: 0.35,
    // ===== 新增：射击系统参数 =====
    fireMode: 'pump',
    magazineSize: 6,
    reloadTime: 2200,
    emptyReloadTime: 2800,
    recoilVertical: 3.0,
    recoilHorizontal: 1.5,
    recoilRecoveryRate: 0.004,
    spreadBase: 0,
    spreadMax: 0,
    spreadIncrement: 0,
    spreadRecoveryRate: 0.005,
    bulletSpread: 0.35,
    fireInterval: 833,
  },
  grenade: {
    type: 'grenade',
    name: '手雷',
    kind: 'throw',
    damage: 60,
    ammo: 3,
    range: 7,
    cooldown: 900,
    knockback: 10,
  },
  // ===== 新增枪械类型 =====
  smg: {
    type: 'smg',
    name: '冲锋枪',
    kind: 'ranged',
    damage: 8, // 单发伤害8点
    ammo: 30,
    range: 12,
    cooldown: 180,
    knockback: 3,
    // ===== 新增：射击系统参数 =====
    fireMode: 'auto',
    magazineSize: 30,
    reloadTime: 1800,
    recoilVertical: 1.5,
    recoilHorizontal: 0.8,
    recoilRecoveryRate: 0.001,
    spreadBase: 0.05,
    spreadMax: 0.3,
    spreadIncrement: 0.02,
    spreadRecoveryRate: 0.002,
    fireInterval: 100,
  },
  rifle: {
    type: 'rifle',
    name: '突击步枪',
    kind: 'ranged',
    damage: 12, // 单发伤害12点
    ammo: 25,
    range: 16,
    cooldown: 300,
    knockback: 5,
    // ===== 新增：射击系统参数 =====
    fireMode: 'auto',
    magazineSize: 25,
    reloadTime: 1800,
    recoilVertical: 1.0,
    recoilHorizontal: 0.4,
    recoilRecoveryRate: 0.0015,
    spreadBase: 0.02,
    spreadMax: 0.15,
    spreadIncrement: 0.008,
    spreadRecoveryRate: 0.0025,
    fireInterval: 143,
  },
  sniper: {
    type: 'sniper',
    name: '狙击枪',
    kind: 'ranged',
    damage: 60, // 单发伤害60点
    ammo: 5,
    range: 20,
    cooldown: 1500,
    knockback: 12,
    // ===== 新增：射击系统参数 =====
    fireMode: 'bolt',
    magazineSize: 5,
    reloadTime: 2500,
    recoilVertical: 5.0,
    recoilHorizontal: 2.0,
    recoilRecoveryRate: 0.006,
    spreadBase: 0,
    spreadMax: 0,
    spreadIncrement: 0,
    spreadRecoveryRate: 0.01,
    fireInterval: 1250,
  },
  launcher: {
    type: 'launcher',
    name: '榴弹发射器',
    kind: 'throw',
    damage: 50, // 爆炸中心伤害50点
    ammo: 4,
    range: 8,
    cooldown: 900,
    knockback: 15,
    // ===== 新增：射击系统参数 =====
    fireMode: 'semi',
    magazineSize: 4,
    reloadTime: 2800,
    recoilVertical: 2.5,
    recoilHorizontal: 1.0,
    recoilRecoveryRate: 0.003,
    spreadBase: 0,
    spreadMax: 0,
    spreadIncrement: 0,
    spreadRecoveryRate: 0.005,
    fireInterval: 667,
  },
};

/** 结算排名 */
export interface PlayerRank {
  playerId: string;
  nickname: string;
  color: PlayerColor;
  kills: number;
  deaths: number;
  rank: number;
  isMVP: boolean;
  // ===== 血量系统新增统计 =====
  /** 造成总伤害 */
  damageDealt: number;
  /** 受到总伤害 */
  damageReceived: number;
}

// ============ 配置常量 ============

export const GAME_CONFIG = {
  matchDuration: 5 * 60 * 1000, // 5分钟
  respawnDelay: 2500,
  invincibleDuration: 1000,
  firstWeaponDelay: 10000,
  weaponRefreshInterval: 8000,
  weaponExpireTime: 15000,
  inputSendRate: 20, // 每秒20次（提升操作响应）
  stateSyncRate: 15, // 每秒15次（性能优化：降低同步频率）
  renderRate: 60, // 每秒60帧渲染（提升流畅度）
  baseMapWidth: 1920,
  baseMapHeight: 1080,
  widthScalePerPlayer: 0.15,
  heightScalePerPlayer: 0.10,
  minPlayers: 2,
  maxPlayers: 10,

  // ===== 操作手感优化参数 =====
  // 水平移动系统（加速度+摩擦力模式）
  // 目标：跟手、平滑、无滑步感

  // 重力系统
  gravity: 0.85, // 基础重力（备用）
  gravityRising: 0.68, // 上升阶段重力（更轻，模拟真实跳跃手感）
  gravityFalling: 1.2, // 下落阶段重力（更快，避免发飘）

  // 水平移动核心参数
  moveSpeed: 4.5, // 最大水平速度（像素/帧）
  // 推荐：4.5-5.5，太快会滑步，太慢跟不上手

  groundAcceleration: 15, // 地面起步加速度（像素/帧²）
  // 推荐：15-20，快速起步，0.3-0.4秒达到最大速度
  // 计算：从静止加速到maxSpeed耗时 = maxSpeed / accel ≈ 0.3s

  airAcceleration: 10, // 空中加速度（像素/帧²）
  // 推荐：9-12（60%-70%地面控制），允许空中微调方向
  // 空中控制较弱，符合物理直觉，避免空中"漂移"

  groundFriction: 22.5, // 地面停止减速度（像素/帧²）
  // 推荐：20-25，松开方向键后0.2s内平滑减速到0
  // 计算：从maxSpeed减速到0耗时 = maxSpeed / friction ≈ 0.2s
  // 关键：不能骤停，否则有"刹车感"

  airFriction: 15, // 空中停止减速度（像素/帧²）
  // 推荐：10-15，空中减速稍慢，模拟空气阻力
  // 空中松键后约0.3s归零，避免空中急停

  // 跳跃系统
  jumpForce: 20.0, // 最大跳跃力
  jumpForceMin: 12.0, // 最小跳跃力（短按）
  jumpForceMax: 20.0, // 最大跳跃力（长按）
  maxJumps: 2, // 二段跳
  coyoteTime: 100, // 土狼时间（ms，离地后仍可跳跃）
  jumpBufferTime: 150, // 跳跃缓冲（ms，落地前按下自动起跳）
  jumpDoubleDelay: 100, // 二段跳解锁延迟（ms）
  jumpDoubleForceRatio: 0.85, // 二段跳力度比例

  // 攻击系统
  attackHitboxWidth: 40, // 攻击判定宽度
  attackHitboxHeight: 30, // 攻击判定高度
  attackMoveSpeedRatio: 0.5, // 攻击时移动速度比例
  attackCancelWindow: 100, // 后摇取消窗口（ms）
  hitStunDuration: 100, // 受击硬直（ms）

  // 输入缓冲
  inputBufferTime: 120, // 输入缓冲窗口（ms）

  // ===== 下跳穿越平台参数 =====
  // 功能：按下S键/向下键/摇杆向下75%阈值，从当前平台穿落到下一层
  // 触发规则：边沿触发（按住不重复），仅站立状态有效
  dropPlatformDisableTime: 150, // 平台碰撞禁用时间（ms），临时禁用脚下平台碰撞体
  dropJoystickThreshold: 0.75, // 手机端摇杆向下触发阈值（强度0-1，向下75%触发）
  dropBottomPlatformProtection: true, // 最底层平台不可穿越（防止掉出地图）
  dropSpikeProtection: true, // 尖刺平台不可穿越（防止误穿尖刺）
} as const;

// ============ 武器视觉特效配置 ============

/** 武器外观参数 */
export interface WeaponVisualConfig {
  /** 武器长度（用于持握位置） */
  length: number;
  /** 武器宽度 */
  width: number;
  /** 武器颜色 */
  color: number;
  /** 手柄颜色 */
  handleColor?: number;
  /** 攻击时前摇时间（ms） */
  windupTime: number;
  /** 判定帧时间（ms） */
  hitTime: number;
  /** 后摇时间（ms） */
  recoveryTime: number;
  /** 挥砍弧度（近战） */
  swingArc?: number;
  /** 后坐力动画强度 */
  recoilStrength?: number;
}

/** 命中反馈参数 */
export interface HitFeedbackConfig {
  /** 闪白持续时间（ms） */
  flashDuration: number;
  /** 粒子数量 */
  particleCount: number;
  /** 粒子颜色（武器颜色） */
  particleColor: number;
  /** 震屏强度 */
  shakeIntensity: number;
  /** 震屏持续时间（ms） */
  shakeDuration: number;
}

/** 弹道视觉参数 */
export interface ProjectileVisualConfig {
  /** 拖尾长度 */
  trailLength: number;
  /** 拖尾宽度 */
  trailWidth: number;
  /** 拖尾透明度 */
  trailAlpha: number;
  /** 弹丸大小 */
  size: number;
  /** 弹丸颜色 */
  color: number;
  /** 是否旋转（手雷） */
  rotate?: boolean;
  /** 枪火特效持续时间（ms） */
  muzzleFlashTime?: number;
}

/** 武器视觉配置表 */
export const WEAPON_VISUAL_CONFIGS: Record<WeaponType, WeaponVisualConfig> = {
  fist: {
    length: 6,
    width: 6,
    color: 0xcccccc,
    windupTime: 50,
    hitTime: 80,
    recoveryTime: 230,
  },
  sword: {
    length: 24,
    width: 2,
    color: 0xe8e8ef,
    handleColor: 0x664433,
    windupTime: 60,
    hitTime: 100,
    recoveryTime: 100,
    swingArc: Math.PI * 0.6,
  },
  hammer: {
    length: 16,
    width: 14,
    color: 0x9b5de5,
    handleColor: 0x664433,
    windupTime: 200,
    hitTime: 150,
    recoveryTime: 210,
    recoilStrength: 0.8,
  },
  pistol: {
    length: 14,
    width: 5,
    color: 0x3a86ff,
    handleColor: 0x222222,
    windupTime: 40,
    hitTime: 60,
    recoveryTime: 280,
    recoilStrength: 0.3,
  },
  shotgun: {
    length: 18,
    width: 7,
    color: 0xff9f1c,
    handleColor: 0x442211,
    windupTime: 80,
    hitTime: 100,
    recoveryTime: 540,
    recoilStrength: 0.7,
  },
  grenade: {
    length: 10,
    width: 10,
    color: 0x3ddc84,
    handleColor: 0x884400,
    windupTime: 120,
    hitTime: 80,
    recoveryTime: 700,
  },
  // ===== 新增枪械视觉配置 =====
  smg: {
    length: 45,
    width: 18,
    color: 0x1A1A1A,
    handleColor: 0x404040,
    windupTime: 30,
    hitTime: 50,
    recoveryTime: 150,
    recoilStrength: 0.2,
  },
  rifle: {
    length: 58,
    width: 20,
    color: 0x3D5C3D,
    handleColor: 0x1A1A1A,
    windupTime: 50,
    hitTime: 70,
    recoveryTime: 270,
    recoilStrength: 0.4,
  },
  sniper: {
    length: 72,
    width: 18,
    color: 0x1A1A1A,
    handleColor: 0x404040,
    windupTime: 100,
    hitTime: 80,
    recoveryTime: 1400,
    recoilStrength: 1.0,
  },
  launcher: {
    length: 38,
    width: 26,
    color: 0x404040,
    handleColor: 0xFF6B00,
    windupTime: 80,
    hitTime: 100,
    recoveryTime: 820,
    recoilStrength: 0.8,
  },
};

/** 命中反馈配置表 */
export const HIT_FEEDBACK_CONFIGS: Record<WeaponType, HitFeedbackConfig> = {
  fist: {
    flashDuration: 100,
    particleCount: 6,
    particleColor: 0xcccccc,
    shakeIntensity: 0,
    shakeDuration: 0,
  },
  sword: {
    flashDuration: 100,
    particleCount: 8,
    particleColor: 0xe8e8ef,
    shakeIntensity: 0.5,
    shakeDuration: 50,
  },
  hammer: {
    flashDuration: 150,
    particleCount: 12,
    particleColor: 0x9b5de5,
    shakeIntensity: 2.5,
    shakeDuration: 120,
  },
  pistol: {
    flashDuration: 100,
    particleCount: 5,
    particleColor: 0x3a86ff,
    shakeIntensity: 0.2,
    shakeDuration: 30,
  },
  shotgun: {
    flashDuration: 120,
    particleCount: 10,
    particleColor: 0xff9f1c,
    shakeIntensity: 0.6,
    shakeDuration: 60,
  },
  grenade: {
    flashDuration: 200,
    particleCount: 20,
    particleColor: 0x3ddc84,
    shakeIntensity: 3.5,
    shakeDuration: 150,
  },
  // ===== 新增枪械命中反馈 =====
  smg: {
    flashDuration: 80,
    particleCount: 4,
    particleColor: 0x1A1A1A,
    shakeIntensity: 0.1,
    shakeDuration: 20,
  },
  rifle: {
    flashDuration: 100,
    particleCount: 6,
    particleColor: 0x3D5C3D,
    shakeIntensity: 0.3,
    shakeDuration: 40,
  },
  sniper: {
    flashDuration: 150,
    particleCount: 8,
    particleColor: 0x1A1A1A,
    shakeIntensity: 1.5,
    shakeDuration: 100,
  },
  launcher: {
    flashDuration: 200,
    particleCount: 18,
    particleColor: 0xFF6B00,
    shakeIntensity: 3.0,
    shakeDuration: 130,
  },
};

/** 弹道视觉配置表 */
export const PROJECTILE_VISUAL_CONFIGS: Record<WeaponType, ProjectileVisualConfig> = {
  fist: {
    trailLength: 0,
    trailWidth: 0,
    trailAlpha: 0,
    size: 0,
    color: 0xcccccc,
  },
  sword: {
    trailLength: 0,
    trailWidth: 0,
    trailAlpha: 0,
    size: 0,
    color: 0xe8e8ef,
  },
  hammer: {
    trailLength: 0,
    trailWidth: 0,
    trailAlpha: 0,
    size: 0,
    color: 0x9b5de5,
  },
  pistol: {
    trailLength: 12,
    trailWidth: 2,
    trailAlpha: 0.5,
    size: 3,
    color: 0xffdd44,
    muzzleFlashTime: 80,
  },
  shotgun: {
    trailLength: 8,
    trailWidth: 3,
    trailAlpha: 0.6,
    size: 4,
    color: 0xffaa00,
    muzzleFlashTime: 100,
  },
  grenade: {
    trailLength: 0,
    trailWidth: 0,
    trailAlpha: 0,
    size: 8,
    color: 0x3ddc84,
    rotate: true,
  },
  // ===== 新增枪械弹道配置 =====
  smg: {
    trailLength: 10,
    trailWidth: 2,
    trailAlpha: 0.4,
    size: 2,
    color: 0xffdd44,
    muzzleFlashTime: 60,
  },
  rifle: {
    trailLength: 15,
    trailWidth: 3,
    trailAlpha: 0.5,
    size: 3,
    color: 0xffdd44,
    muzzleFlashTime: 90,
  },
  sniper: {
    trailLength: 25, // 狙击枪拖尾最长最粗
    trailWidth: 5,
    trailAlpha: 0.7,
    size: 5,
    color: 0xffaa00,
    muzzleFlashTime: 120,
  },
  launcher: {
    trailLength: 0,
    trailWidth: 0,
    trailAlpha: 0,
    size: 10, // 榴弹较大
    color: 0xFF6B00,
    rotate: true,
  },
};
