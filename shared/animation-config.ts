/**
 * 角色动画系统配置 - 测试环境专用
 * 
 * 功能：
 * 1. 在现有基础动作上扩展动作状态
 * 2. 所有动作之间加入平滑插值过渡
 * 3. 保持极简扁平火柴人调性，不增加复杂贴图
 */

// ========== 动作状态定义 ==========

export type ActionState =
  | 'idle'       // 待机呼吸
  | 'run'        // 奔跑
  | 'jump_rise'  // 跳跃上升阶段
  | 'jump_fall'  // 跳跃下落阶段
  | 'land'       // 落地缓冲
  | 'attack_windup'    // 攻击前摇
  | 'attack_hit'       // 攻击判定帧
  | 'attack_recovery'  // 攻击后摇
  | 'hit'        // 受击反应
  | 'dead_fall'  // 死亡倒地
  | 'dead_dissolve';   // 死亡消散

// ========== 动画过渡配置 ==========

export const ANIMATION_TRANSITION_CONFIG = {
  /** 所有动作切换过渡时间（ms） */
  transitionDuration: 80,
  /** 位置过渡（落地缓冲等） */
  positionTransition: 50,
  /** 角度过渡（转身等） */
  angleTransition: 60,
  /** 缩放过渡（呼吸等） */
  scaleTransition: 100,
} as const;

// ========== 待机呼吸动画配置 ==========

export const IDLE_BREATHING_CONFIG = {
  /** 呼吸周期（ms） */
  cycleDuration: 2000,
  /** 胸部起伏幅度（像素） */
  chestRise: 2,
  /** 身体整体起伏 */
  bodyRise: 1,
  /** 呼吸动画帧率对齐物理帧 */
  frameAlignment: true,
} as const;

// ========== 奔跑动画配置 ==========

export const RUN_ANIMATION_CONFIG = {
  /** 手臂摆动角度（弧度） */
  armSwingAngle: Math.PI * 0.3,
  /** 腿部摆动角度（弧度） */
  legSwingAngle: Math.PI * 0.25,
  /** 身体前倾角度（弧度） */
  bodyLeanAngle: Math.PI * 0.05,
  /** 摆动周期（ms），与速度对齐 */
  swingCycle: 400,
  /** 动画帧率与物理帧严格对齐 */
  physicsFrameSync: true,
  /** 速度阈值：触发奔跑动画 */
  speedThreshold: 2.0,
} as const;

// ========== 跳跃动画配置 ==========

export const JUMP_ANIMATION_CONFIG = {
  /** 起跳时身体蜷缩比例 */
  crouchRatio: 0.85,
  /** 起跳蜷缩持续时间（ms） */
  crouchDuration: 150,
  /** 空中上升阶段腿部姿态（下垂程度） */
  riseLegAngle: Math.PI * 0.1,
  /** 空中下落阶段腿部姿态 */
  fallLegAngle: Math.PI * 0.15,
  /** 手臂空中姿态 */
  airArmAngle: Math.PI * 0.2,
  /** 上升/下落阶段判定速度阈值 */
  riseSpeedThreshold: 2.0,
} as const;

// ========== 落地缓冲动画配置 ==========

export const LAND_BUFFER_CONFIG = {
  /** 落地缓冲下蹲比例 */
  squatRatio: 0.85,
  /** 基础缓冲持续时间（ms） */
  baseBufferDuration: 100,
  /** 落地高度越高缓冲越明显系数 */
  heightMultiplier: 0.05,
  /** 最大缓冲持续时间（ms） */
  maxBufferDuration: 200,
  /** 缓冲反弹幅度 */
  reboundRatio: 1.05,
} as const;

// ========== 受击反应动画配置 ==========

export const HIT_REACTION_CONFIG = {
  /** 受击后仰角度（弧度） */
  backwardLeanAngle: Math.PI * 0.15,
  /** 闪白持续时间（ms） */
  flashDuration: 100,
  /** 击退位移距离（像素） */
  knockbackDistance: 10,
  /** 受击硬直时间（ms） */
  stunDuration: 100,
  /** 身体压缩比例 */
  squashRatio: 0.9,
} as const;

// ========== 死亡动画配置 ==========

export const DEATH_ANIMATION_CONFIG = {
  /** 倒地阶段持续时间（ms） */
  fallDuration: 500,
  /** 倒地角度变化（弧度） */
  fallAngle: Math.PI * 0.5,
  /** 倒地时的肢体松弛程度 */
  limbRelaxFactor: 0.3,
  /** 消散阶段持续时间（ms） */
  dissolveDuration: 800,
  /** 消散时透明度变化 */
  dissolveAlphaStart: 1.0,
  /** 消散粒子数量 */
  dissolveParticles: 15,
  /** 消散粒子扩散半径 */
  dissolveRadius: 30,
  /** 替代原有的瞬间消失 */
  instantRemove: false,
} as const;

// ========== 武器持握动画配置 ==========

export const WEAPON_Grip_CONFIG = {
  /** 拳头：自然握拳 */
  fist: {
    gripType: 'closed_fist',
    offsetX: 0,
    offsetY: 0,
    rotation: 0,
  },
  /** 短剑：单手持握 */
  sword: {
    gripType: 'single_hand',
    offsetX: 12,
    offsetY: 2,
    rotation: Math.PI * 0.1,
  },
  /** 战锤：双手举握 */
  hammer: {
    gripType: 'two_hand_lift',
    offsetX: 0,
    offsetY: -15,
    rotation: Math.PI * 0.5, // 垂直举握
    secondHandOffsetX: -8,
    secondHandOffsetY: 8,
  },
  /** 手枪：单手持枪平举 */
  pistol: {
    gripType: 'single_hand_aim',
    offsetX: 14,
    offsetY: 0,
    rotation: 0,
  },
  /** 霰弹枪：双手持枪 */
  shotgun: {
    gripType: 'two_hand_aim',
    offsetX: 18,
    offsetY: 2,
    rotation: 0,
    secondHandOffsetX: -12,
    secondHandOffsetY: 0,
  },
  /** 手雷：单手握持 */
  grenade: {
    gripType: 'single_hand_hold',
    offsetX: 8,
    offsetY: 4,
    rotation: 0,
  },
} as const;

// ========== 武器攻击动画配置 ==========

export const WEAPON_ATTACK_ANIMATION_CONFIG = {
  /** 拳头：短距离拳风光效 */
  fist: {
    attackType: 'punch',
    windupPose: 'arm_extend_prepare',
    hitPose: 'arm_extend_full',
    recoveryPose: 'arm_return',
    punchRangeVisual: 20, // 拳风光效距离
    punchGlowColor: 0xcccccc,
    punchGlowAlpha: 0.5,
  },
  /** 短剑：挥砍弧形刀光 */
  sword: {
    attackType: 'slash',
    slashArc: Math.PI * 0.6, // 挥砍弧度
    slashTrailColor: 0xffffff,
    slashTrailAlpha: 0.4,
    slashTrailDuration: 150,
    slashTrailWidth: 3,
  },
  /** 战锤：砸击大范围扇形光效 */
  hammer: {
    attackType: 'smash',
    smashArc: Math.PI * 0.8, // 扇形光效弧度
    smashTrailColor: 0x9b5de5,
    smashTrailAlpha: 0.6,
    smashRangeVisual: 70,
    groundImpactRadius: 40, // 命中地面冲击波半径
    groundImpactColor: 0x666666,
    groundImpactDuration: 200,
  },
  /** 手枪：扣扳机+枪身后坐 */
  pistol: {
    attackType: 'shoot',
    triggerPose: 'trigger_pull',
    recoilAngle: Math.PI * 0.05,
    recoilDuration: 80,
    muzzleFlashSize: 5,
    muzzleFlashColor: 0xffdd44,
    muzzleFlashDuration: 60,
  },
  /** 霰弹枪：大范围枪火+弹丸扩散 */
  shotgun: {
    attackType: 'spread_shot',
    recoilAngle: Math.PI * 0.08,
    recoilDuration: 120,
    muzzleFlashSize: 10,
    muzzleFlashColor: 0xffaa00,
    muzzleFlashDuration: 100,
    spreadAngle: Math.PI * 0.35,
  },
  /** 手雷：投掷动作 */
  grenade: {
    attackType: 'throw',
    windupPose: 'arm_raise',
    throwPose: 'arm_extend_forward',
    throwForceVisual: 1.0,
  },
} as const;

// ========== 武器惯性摆动配置 ==========

export const WEAPON_INERTIA_CONFIG = {
  /** 跑步时武器摆动幅度 */
  runSwingAmplitude: Math.PI * 0.05,
  /** 跑步时武器摆动周期（ms） */
  runSwingCycle: 400,
  /** 跳跃时武器摆动幅度 */
  jumpSwingAmplitude: Math.PI * 0.08,
  /** 落地时武器摆动幅度 */
  landSwingAmplitude: Math.PI * 0.1,
  /** 摆动衰减时间（ms） */
  swingDecayTime: 200,
} as const;

// ========== 武器地面展示配置 ==========

export const WEAPON_GROUND_CONFIG = {
  /** 上下浮动幅度（像素） */
  floatAmplitude: 3,
  /** 浮动周期（ms） */
  floatCycle: 1000,
  /** 微弱发光半径 */
  glowRadius: 8,
  /** 发光颜色（武器颜色） */
  glowAlpha: 0.3,
  /** 发光周期（ms） */
  glowCycle: 800,
  /** 造型清晰可辨认（尺寸比例） */
  sizeRatio: 1.0,
} as const;

// ========== 性能控制配置 ==========

export const ANIMATION_PERFORMANCE_CONFIG = {
  /** 10人同屏场景下，动作动画不造成明显帧率下降 */
  maxCharacters: 10,
  /** 动画更新频率（ms） */
  updateInterval: 16, // 60fps
  /** 对象池启用 */
  useObjectPool: true,
  /** 粒子池大小 */
  particlePoolSize: 200,
  /** 特效池大小 */
  effectPoolSize: 50,
} as const;