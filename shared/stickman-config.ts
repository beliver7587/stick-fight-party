/**
 * 火柴人分段肢体系统配置
 * 
 * 功能：
 * 1. 定义分段式肢体结构（头部、躯干、四肢）
 * 2. 定义各动作姿态的肢体角度配置
 * 3. 支持关节旋转动画
 */

// ========== 肢体配置接口 ==========

/** 肢体部件配置 */
export interface StickmanPartConfig {
  /** 肢体名称 */
  name: string;
  /** 肢体类型 */
  type: 'head' | 'body' | 'arm' | 'leg';
  /** 关节点Y偏移（相对于PLAYER_H） */
  jointY: number;
  /** 肢体长度（px） */
  length: number;
  /** 肢体宽度/粗细（px） */
  width: number;
  /** 默认旋转角度（弧度） */
  defaultAngle: number;
  /** 是否需要镜像（左右肢体） */
  mirror?: boolean;
}

/** 动作姿态配置 */
export interface ActionPoseConfig {
  /** 姿态名称 */
  name: string;
  /** 头部角度（弧度） */
  headAngle?: number;
  /** 躯干角度（弧度） */
  bodyAngle?: number;
  /** 躯干缩放Y（呼吸、压缩等） */
  bodyScaleY?: number;
  /** 左臂角度（弧度） */
  armLAngle?: number;
  /** 右臂角度（弧度） */
  armRAngle?: number;
  /** 左腿角度（弧度） */
  legLAngle?: number;
  /** 右腿角度（弧度） */
  legRAngle?: number;
  /** 整体旋转（身体前倾/后仰） */
  rotation?: number;
  /** 动画周期（ms，用于循环动画） */
  cycle?: number;
  /** 角度波动范围（弧度） */
  angleRange?: number;
}

// ========== 火柴人尺寸常量（细线风格，渲染原点在双脚底部） ==========

export const STICKMAN_CONFIG = {
  /** 火柴人高度（碰撞体积不变） */
  PLAYER_H: 46,
  /** 火柴人宽度（碰撞体积不变） */
  PLAYER_W: 26,
  
  // ========== 分段肢体尺寸定义（细线风格，以双脚底部为原点） ==========
  // 核心原则：头顶在y=-46，脚底在y=0（刚好贴合平台，不穿模）
  
  /** 头部：实心圆形（直径16px） */
  head: {
    /** 头部半径（px） */
    radius: 8,
    /** 头部中心Y偏移（头顶在y=-46） */
    offsetY: -38, // -46 + 8（头顶在-38-8=-46）
  },
  
  /** 躯干：直线（长度32px） */
  body: {
    /** 躯干线条粗细（px，统一为2.5） */
    width: 2.5,
    /** 躯干长度（px） */
    length: 32,
    /** 躯干顶部Y偏移（头顶下方14px） */
    offsetY: -32, // -46 + 14（躯干顶部在y=-32）
  },
  
  /** 左臂：从肩膀关节出发 */
  armL: {
    /** 肩膀关节Y偏移（躯干顶部） */
    jointY: -32, // -46 + 14
    /** 手臂长度（px，自然下垂） */
    length: 20,
    /** 手臂粗细（px） */
    width: 2.5,
  },
  
  /** 右臂：从肩膀关节出发 */
  armR: {
    /** 肩膀关节Y偏移（躯干顶部） */
    jointY: -32, // -46 + 14
    /** 手臂长度（px） */
    length: 20,
    /** 手臂粗细（px） */
    width: 2.5,
  },
  
  /** 左腿：从髋关节出发 */
  legL: {
    /** 髋关节Y偏移（距离脚底10px） */
    jointY: -10, // -46 + 36（髋关节在y=-10）
    /** 腿部长度（px，刚好到脚底） */
    length: 10,
    /** 腿部粗细（px） */
    width: 2.5,
  },
  
  /** 右腿：从髋关节出发 */
  legR: {
    /** 髋关节Y偏移（距离脚底10px） */
    jointY: -10, // -46 + 36
    /** 腿部长度（px，刚好到脚底） */
    length: 10,
    /** 腿部粗细（px） */
    width: 2.5,
  },
  
  // ========== 关节位置汇总（适配新比例） ==========
  
  joints: {
    /** 头部中心 */
    head: { x: 0, y: -38 },
    /** 躯干顶部（肩膀关节） */
    bodyTop: { x: 0, y: -32 },
    /** 躯干底部 */
    bodyBottom: { x: 0, y: 0 },
    /** 左肩 */
    shoulderL: { x: -1, y: -32 },
    /** 右肩 */
    shoulderR: { x: 1, y: -32 },
    /** 髋部 */
    hip: { x: 0, y: -10 },
    /** 左髋 */
    hipL: { x: -1, y: -10 },
    /** 右髋 */
    hipR: { x: 1, y: -10 },
  },
} as const;

// ========== 各动作姿态配置 ==========

export const ACTION_POSES: Record<string, ActionPoseConfig> = {
  // ========== 待机idle：呼吸起伏 + 手臂下垂 + 双腿交替放松 ==========
  
  idle: {
    name: '待机',
    headAngle: 0,
    bodyAngle: 0,
    /** 躯干缩放Y在0.98-1.02之间脉动（呼吸效果） */
    bodyScaleY: 1.0,
    /** 手臂下垂晃动（±5°） */
    armLAngle: 0,
    armRAngle: 0,
    /** 双腿交替放松晃动（±8°） */
    legLAngle: 0,
    legRAngle: 0,
    rotation: 0,
    /** 呼吸周期（2秒） */
    cycle: 2000,
    /** 手臂晃动范围（±5°） */
    angleRange: Math.PI * 0.056, // 5° = 0.087弧度，这里用0.056弧度 ≈ 3.2°
  },
  
  // ========== 跑步run：双腿前后摆动 + 手臂反向摆动 + 身体略微前倾 ==========
  
  run: {
    name: '奔跑',
    headAngle: 0,
    bodyAngle: 0,
    bodyScaleY: 1.0,
    /** 手臂反向摆动（±25°） */
    armLAngle: 0,
    armRAngle: 0,
    /** 双腿前后摆动（±30°） */
    legLAngle: 0,
    legRAngle: 0,
    /** 身体略微前倾（-5°） */
    rotation: -Math.PI * 0.056, // -5°
    /** 摆动周期（与vx成正比） */
    cycle: 400,
    /** 腿部摆动范围（±30°） */
    angleRange: Math.PI * 0.33, // 30° = 0.523弧度
  },
  
  // ========== 跳跃上升jump_rise：腿部弯曲收起 + 手臂向上抬起 + 身体略微蜷缩 ==========
  
  jump_rise: {
    name: '跳跃上升',
    headAngle: 0,
    bodyAngle: 0,
    /** 身体略微蜷缩（压缩90%） */
    bodyScaleY: 0.9,
    /** 手臂向上抬起（-60°） */
    armLAngle: -Math.PI * 0.67, // -60°
    armRAngle: -Math.PI * 0.67,
    /** 腿部弯曲收起（±45°） */
    legLAngle: Math.PI * 0.5, // 45°
    legRAngle: -Math.PI * 0.5,
    rotation: 0,
  },
  
  // ========== 下落jump_fall：腿部自然下垂 + 手臂向两侧张开 ==========
  
  jump_fall: {
    name: '跳跃下落',
    headAngle: 0,
    bodyAngle: 0,
    bodyScaleY: 1.0,
    /** 手臂向两侧张开（±70°） */
    armLAngle: -Math.PI * 0.78, // -70°
    armRAngle: Math.PI * 0.78, // 70°（右侧）
    /** 腿部自然下垂（10°） */
    legLAngle: Math.PI * 0.11, // 10°
    legRAngle: -Math.PI * 0.11,
    rotation: 0,
  },
  
  // ========== 落地缓冲land：腿部下蹲压缩 + 持续0.15s后复位 ==========
  
  land: {
    name: '落地缓冲',
    headAngle: 0,
    bodyAngle: 0,
    /** 腿部下蹲压缩（85%） */
    bodyScaleY: 0.85,
    armLAngle: 0,
    armRAngle: 0,
    /** 腿部下蹲（±20°） */
    legLAngle: Math.PI * 0.22, // 20°
    legRAngle: -Math.PI * 0.22,
    rotation: 0,
    /** 缓冲持续时间（150ms） */
    cycle: 150,
  },
  
  // ========== 攻击前摇attack_windup：手臂后拉蓄力 ==========
  
  attack_windup: {
    name: '攻击前摇',
    headAngle: 0,
    bodyAngle: 0,
    bodyScaleY: 1.0,
    /** 左臂辅助保持平衡 */
    armLAngle: Math.PI * 0.15,
    /** 右臂后拉蓄力（-30°） */
    armRAngle: -Math.PI * 0.33, // -30°
    legLAngle: 0,
    legRAngle: 0,
    rotation: 0,
  },
  
  // ========== 攻击判定帧attack_hit：手臂快速挥击 ==========
  
  attack_hit: {
    name: '攻击判定帧',
    headAngle: 0,
    bodyAngle: 0,
    bodyScaleY: 1.0,
    armLAngle: Math.PI * 0.15,
    /** 右臂快速挥击（-120°） */
    armRAngle: -Math.PI * 0.67, // -120°
    legLAngle: 0,
    legRAngle: 0,
    /** 身体略微前倾 */
    rotation: -Math.PI * 0.08,
  },
  
  // ========== 攻击后摇attack_recovery：手臂缓慢复位 ==========
  
  attack_recovery: {
    name: '攻击后摇',
    headAngle: 0,
    bodyAngle: 0,
    bodyScaleY: 1.0,
    armLAngle: Math.PI * 0.1,
    /** 右臂缓慢复位（-60°） */
    armRAngle: -Math.PI * 0.33,
    legLAngle: 0,
    legRAngle: 0,
    rotation: 0,
  },
  
  // ========== 受击hit：身体后仰 + 手臂张开 + 闪白效果 ==========
  
  hit: {
    name: '受击',
    headAngle: Math.PI * 0.1,
    bodyAngle: 0,
    /** 身体压缩（90%） */
    bodyScaleY: 0.9,
    /** 手臂张开（±80°） */
    armLAngle: -Math.PI * 0.89, // -80°
    armRAngle: Math.PI * 0.89,
    legLAngle: 0,
    legRAngle: 0,
    /** 身体后仰（15°） */
    rotation: Math.PI * 0.17, // 15°
  },
  
  // ========== 死亡倒地dead_fall：肢体瘫软 + 缓慢倒地 ==========
  
  dead_fall: {
    name: '死亡倒地',
    /** 头部下垂 */
    headAngle: Math.PI * 0.3,
    bodyAngle: 0,
    bodyScaleY: 1.0,
    /** 肢体瘫软（所有角度趋向0°） */
    armLAngle: Math.PI * 0.2,
    armRAngle: -Math.PI * 0.2,
    legLAngle: 0,
    legRAngle: 0,
    /** 缓慢倒地（从0°到90°） */
    rotation: Math.PI * 0.5, // 90°
    /** 倒地持续时间（500ms） */
    cycle: 500,
  },
  
  // ========== 死亡消散dead_dissolve：淡出消散 ==========
  
  dead_dissolve: {
    name: '死亡消散',
    headAngle: Math.PI * 0.3,
    bodyAngle: 0,
    bodyScaleY: 1.0,
    armLAngle: Math.PI * 0.2,
    armRAngle: -Math.PI * 0.2,
    legLAngle: 0,
    legRAngle: 0,
    rotation: Math.PI * 0.5,
  },
  
  // ========== 持枪姿态（手枪/霰弹枪） ==========
  
  gun_aim: {
    name: '持枪瞄准',
    headAngle: 0,
    bodyAngle: 0,
    bodyScaleY: 1.0,
    /** 左臂辅助稳定 */
    armLAngle: Math.PI * 0.1,
    /** 右臂持枪平举（-20°） */
    armRAngle: -Math.PI * 0.22,
    legLAngle: 0,
    legRAngle: 0,
    rotation: 0,
  },
  
  // ========== 投掷姿态（手雷） ==========
  
  throw_windup: {
    name: '投掷前摇',
    headAngle: 0,
    bodyAngle: 0,
    bodyScaleY: 1.0,
    armLAngle: 0,
    /** 右臂高举（-90°） */
    armRAngle: -Math.PI * 0.5,
    legLAngle: 0,
    legRAngle: 0,
    rotation: 0,
  },
  
  throw_release: {
    name: '投掷释放',
    headAngle: 0,
    bodyAngle: 0,
    bodyScaleY: 1.0,
    armLAngle: 0,
    /** 右臂向前伸展（0°） */
    armRAngle: 0,
    legLAngle: 0,
    legRAngle: 0,
    /** 身体略微前倾 */
    rotation: -Math.PI * 0.1,
  },
};

// ========== 武器攻击姿态映射 ==========

export const WEAPON_ATTACK_POSE_MAP: Record<string, { windup: string; hit: string; recovery: string }> = {
  fist: {
    windup: 'attack_windup',
    hit: 'attack_hit',
    recovery: 'attack_recovery',
  },
  sword: {
    windup: 'attack_windup',
    hit: 'attack_hit',
    recovery: 'attack_recovery',
  },
  hammer: {
    windup: 'attack_windup',
    hit: 'attack_hit',
    recovery: 'attack_recovery',
  },
  pistol: {
    windup: 'gun_aim',
    hit: 'gun_aim',
    recovery: 'gun_aim',
  },
  shotgun: {
    windup: 'gun_aim',
    hit: 'gun_aim',
    recovery: 'gun_aim',
  },
  grenade: {
    windup: 'throw_windup',
    hit: 'throw_release',
    recovery: 'idle',
  },
};