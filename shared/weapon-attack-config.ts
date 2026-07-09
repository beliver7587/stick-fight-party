/**
 * 武器攻击系统配置 - 6款枪械完整攻击参数
 *
 * 包含：射击模式、弹匣容量、换弹时长、后坐力、扩散、伤害衰减等
 * 所有数值严格遵循任务规格，确保服务端权威判定
 */

/** 射击模式 */
export type FireMode =
  | 'semi'      // 半自动：点击一次发射一发，不能按住连射（手枪、榴弹发射器）
  | 'auto'      // 全自动：按住按键持续射击（冲锋枪、突击步枪）
  | 'pump'      // 泵动式：射击后有强制泵动间隔（霰弹枪）
  | 'bolt';     // 栓动式：射击后有较长上膛间隔（狙击枪）

/** 武器攻击配置接口 */
export interface WeaponAttackConfig {
  type: string;
  name: string;
  kind: 'melee' | 'ranged' | 'throw';

  // ===== 射击模式系统 =====
  /** 射击模式 */
  fireMode: FireMode;
  /** 弹匣容量 */
  magazineSize: number;
  /** 总弹药数量（储备弹药） */
  totalAmmo: number;
  /** 换弹时长（毫秒） */
  reloadTime: number;
  /** 空仓换弹时长（毫秒，部分武器空仓换弹时间更长） */
  emptyReloadTime?: number;

  // ===== 射击参数 =====
  /** 单发伤害 */
  damage: number;
  /** 射击间隔（毫秒） */
  fireInterval: number;
  /** 子弹速度（像素/帧） */
  bulletSpeed: number;
  /** 弹丸数量（霰弹枪散射） */
  bulletCount: number;
  /** 弹丸扩散角度（弧度，霰弹枪扇形扩散） */
  bulletSpread: number;
  /** 击退力 */
  knockback: number;

  // ===== 后坐力体系 =====
  /** 垂直后坐力（枪口上跳幅度） */
  recoilVertical: number;
  /** 水平后坐力（左右偏移幅度） */
  recoilHorizontal: number;
  /** 后坐力恢复速度（每毫秒恢复的角度） */
  recoilRecoveryRate: number;

  // ===== 弹道扩散系统 =====
  /** 基础扩散角度（弧度） */
  spreadBase: number;
  /** 最大扩散角度（弧度） */
  spreadMax: number;
  /** 每次射击增加的扩散角度 */
  spreadIncrement: number;
  /** 扩散恢复速度（每毫秒恢复的角度） */
  spreadRecoveryRate: number;

  // ===== 伤害衰减 =====
  /** 是否启用伤害衰减 */
  hasDamageFalloff: boolean;
  /** 无衰减距离（像素） */
  noFalloffDistance: number;
  /** 最小伤害距离（像素，衰减到damageMin的距离） */
  maxFalloffDistance: number;
  /** 最小伤害比例（0-1，例如0.5表示衰减到50%伤害） */
  damageMinRatio: number;

  // ===== 命中反馈 =====
  /** 受击硬直时长（毫秒） */
  hitStunDuration: number;
  /** 闪白时长（毫秒） */
  flashDuration: number;

  // ===== 特殊参数 =====
  /** 榴弹爆炸半径（像素，仅launcher） */
  explosionRadius?: number;
  /** 爆炸中心伤害（仅launcher） */
  explosionCenterDamage?: number;
  /** 爆炸边缘伤害（仅launcher） */
  explosionEdgeDamage?: number;
  /** 榴弹重力系数（仅launcher） */
  grenadeGravity?: number;
  /** 榴弹旋转速度（仅launcher，视觉） */
  grenadeRotationSpeed?: number;
}

/**
 * 6款枪械完整攻击配置
 * 严格按照任务规格定义参数
 */
export const WEAPON_ATTACK_CONFIGS: Record<string, WeaponAttackConfig> = {
  // ===== 1. 手枪 =====
  // 射击模式：半自动（点击一次发射一发，不能按住连射）
  // 弹匣容量：12发
  // 射速：最快每秒4发（250ms间隔）
  // 弹道：直线飞行，精准度极高，几乎无扩散
  // 伤害：单发15点
  // 换弹时长：1.2秒（1200ms）
  // 后坐力：轻微
  pistol: {
    type: 'pistol',
    name: '手枪',
    kind: 'ranged',

    fireMode: 'semi',
    magazineSize: 12,
    totalAmmo: 12,
    reloadTime: 1200,

    damage: 15,
    fireInterval: 250,
    bulletSpeed: 14,
    bulletCount: 1,
    bulletSpread: 0,
    knockback: 4,

    recoilVertical: 0.5,
    recoilHorizontal: 0.1,
    recoilRecoveryRate: 0.002,

    spreadBase: 0,
    spreadMax: 0.05,
    spreadIncrement: 0.01,
    spreadRecoveryRate: 0.003,

    hasDamageFalloff: false,
    noFalloffDistance: 1000,
    maxFalloffDistance: 2000,
    damageMinRatio: 1.0,

    hitStunDuration: 50,
    flashDuration: 100,
  },

  // ===== 2. 冲锋枪 =====
  // 射击模式：全自动（按住按键持续射击）
  // 弹匣容量：30发
  // 射速：每秒10发（100ms间隔）
  // 弹道：直线飞行，连续射击后坐力逐渐变大，弹道扩散明显
  // 伤害：单发8点
  // 换弹时长：1.8秒（1800ms）
  // 后坐力：枪口上跳明显
  // 表现：枪火连续快速闪烁，子弹拖尾密集
  smg: {
    type: 'smg',
    name: '冲锋枪',
    kind: 'ranged',

    fireMode: 'auto',
    magazineSize: 30,
    totalAmmo: 30,
    reloadTime: 1800,

    damage: 8,
    fireInterval: 100,
    bulletSpeed: 12,
    bulletCount: 1,
    bulletSpread: 0,
    knockback: 3,

    recoilVertical: 1.5,
    recoilHorizontal: 0.8,
    recoilRecoveryRate: 0.001,

    spreadBase: 0.05,
    spreadMax: 0.3,
    spreadIncrement: 0.02,
    spreadRecoveryRate: 0.002,

    hasDamageFalloff: true,
    noFalloffDistance: 200,
    maxFalloffDistance: 600,
    damageMinRatio: 0.6,

    hitStunDuration: 30,
    flashDuration: 80,
  },

  // ===== 3. 霰弹枪 =====
  // 射击模式：泵动式（点击一次发射，射击后有强制泵动间隔）
  // 弹匣容量：6发
  // 射速：每秒1.2发（833ms间隔）
  // 弹道：一次发射8颗弹丸，呈扇形扩散
  // 伤害：单颗弹丸10点，全中80点
  // 换弹时长：2.2秒（2200ms）
  // 后坐力：强后坐力，角色身体明显后仰
  // 表现：枪口火焰大且宽，多道弹丸拖尾同时射出
  shotgun: {
    type: 'shotgun',
    name: '霰弹枪',
    kind: 'ranged',

    fireMode: 'pump',
    magazineSize: 6,
    totalAmmo: 6,
    reloadTime: 2200,
    emptyReloadTime: 2800, // 空仓换弹时间更长

    damage: 10,
    fireInterval: 833,
    bulletSpeed: 11,
    bulletCount: 8,
    bulletSpread: 0.35,
    knockback: 8,

    recoilVertical: 3.0,
    recoilHorizontal: 1.5,
    recoilRecoveryRate: 0.004,

    spreadBase: 0,
    spreadMax: 0,
    spreadIncrement: 0,
    spreadRecoveryRate: 0.005,

    hasDamageFalloff: true,
    noFalloffDistance: 150,
    maxFalloffDistance: 400,
    damageMinRatio: 0.4,

    hitStunDuration: 150,
    flashDuration: 120,
  },

  // ===== 4. 突击步枪 =====
  // 射击模式：全自动（按住持续射击）
  // 弹匣容量：25发
  // 射速：每秒7发（143ms间隔）
  // 弹道：直线飞行，后坐力适中，连续射击有轻微扩散
  // 伤害：单发12点
  // 换弹时长：1.8秒（1800ms）
  // 后坐力：适中，枪口缓慢上抬
  // 表现：枪火中等，子弹拖尾清晰
  rifle: {
    type: 'rifle',
    name: '突击步枪',
    kind: 'ranged',

    fireMode: 'auto',
    magazineSize: 25,
    totalAmmo: 25,
    reloadTime: 1800,

    damage: 12,
    fireInterval: 143,
    bulletSpeed: 16,
    bulletCount: 1,
    bulletSpread: 0,
    knockback: 5,

    recoilVertical: 1.0,
    recoilHorizontal: 0.4,
    recoilRecoveryRate: 0.0015,

    spreadBase: 0.02,
    spreadMax: 0.15,
    spreadIncrement: 0.008,
    spreadRecoveryRate: 0.0025,

    hasDamageFalloff: true,
    noFalloffDistance: 300,
    maxFalloffDistance: 800,
    damageMinRatio: 0.7,

    hitStunDuration: 40,
    flashDuration: 100,
  },

  // ===== 5. 狙击枪 =====
  // 射击模式：栓动单发（射击后有较长上膛间隔）
  // 弹匣容量：5发
  // 射速：每秒0.8发（1250ms间隔）
  // 弹道：直线飞行，子弹速度最快，零扩散
  // 伤害：单发60点
  // 换弹时长：2.5秒（2500ms）
  // 后坐力：极强后坐力，角色身体大幅后仰
  // 表现：开枪瞬间强闪光，子弹拖尾粗长高亮
  sniper: {
    type: 'sniper',
    name: '狙击枪',
    kind: 'ranged',

    fireMode: 'bolt',
    magazineSize: 5,
    totalAmmo: 5,
    reloadTime: 2500,

    damage: 60,
    fireInterval: 1250,
    bulletSpeed: 20, // 子弹速度最快
    bulletCount: 1,
    bulletSpread: 0,
    knockback: 12,

    recoilVertical: 5.0,
    recoilHorizontal: 2.0,
    recoilRecoveryRate: 0.006,

    spreadBase: 0,
    spreadMax: 0,
    spreadIncrement: 0,
    spreadRecoveryRate: 0.01,

    hasDamageFalloff: false,
    noFalloffDistance: 1500,
    maxFalloffDistance: 3000,
    damageMinRatio: 1.0,

    hitStunDuration: 200,
    flashDuration: 150,
  },

  // ===== 6. 榴弹发射器 =====
  // 射击模式：半自动（点击一次发射一发）
  // 弹匣容量：4发
  // 射速：每秒1.5发（667ms间隔）
  // 弹道：抛物线物理弹道，受重力影响，落地后触发范围爆炸
  // 伤害：爆炸中心50点，边缘20点（范围伤害）
  // 换弹时长：2.8秒（2800ms）
  // 后坐力：发射有后坐力
  // 表现：榴弹旋转飞行，落地爆炸产生冲击波
  launcher: {
    type: 'launcher',
    name: '榴弹发射器',
    kind: 'throw',

    fireMode: 'semi',
    magazineSize: 4,
    totalAmmo: 4,
    reloadTime: 2800,

    damage: 50,
    fireInterval: 667,
    bulletSpeed: 8,
    bulletCount: 1,
    bulletSpread: 0,
    knockback: 15,

    recoilVertical: 2.5,
    recoilHorizontal: 1.0,
    recoilRecoveryRate: 0.003,

    spreadBase: 0,
    spreadMax: 0,
    spreadIncrement: 0,
    spreadRecoveryRate: 0.005,

    hasDamageFalloff: false,
    noFalloffDistance: 500,
    maxFalloffDistance: 1000,
    damageMinRatio: 1.0,

    hitStunDuration: 200,
    flashDuration: 200,

    // 特殊参数：榴弹爆炸
    explosionRadius: 120,
    explosionCenterDamage: 50,
    explosionEdgeDamage: 20,
    grenadeGravity: 0.6,
    grenadeRotationSpeed: 0.05,
  },

  // ===== 近战武器（兼容现有系统） =====
  fist: {
    type: 'fist',
    name: '拳头',
    kind: 'melee',

    fireMode: 'semi',
    magazineSize: -1,
    totalAmmo: -1,
    reloadTime: 0,

    damage: 10,
    fireInterval: 360,
    bulletSpeed: 0,
    bulletCount: 1,
    bulletSpread: 0,
    knockback: 4,

    recoilVertical: 0,
    recoilHorizontal: 0,
    recoilRecoveryRate: 0,

    spreadBase: 0,
    spreadMax: 0,
    spreadIncrement: 0,
    spreadRecoveryRate: 0,

    hasDamageFalloff: false,
    noFalloffDistance: 100,
    maxFalloffDistance: 200,
    damageMinRatio: 1.0,

    hitStunDuration: 100,
    flashDuration: 100,
  },

  sword: {
    type: 'sword',
    name: '短剑',
    kind: 'melee',

    fireMode: 'semi',
    magazineSize: 15,
    totalAmmo: 15,
    reloadTime: 0,

    damage: 20,
    fireInterval: 260,
    bulletSpeed: 0,
    bulletCount: 1,
    bulletSpread: 0,
    knockback: 6,

    recoilVertical: 0,
    recoilHorizontal: 0,
    recoilRecoveryRate: 0,

    spreadBase: 0,
    spreadMax: 0,
    spreadIncrement: 0,
    spreadRecoveryRate: 0,

    hasDamageFalloff: false,
    noFalloffDistance: 100,
    maxFalloffDistance: 200,
    damageMinRatio: 1.0,

    hitStunDuration: 100,
    flashDuration: 100,
  },

  hammer: {
    type: 'hammer',
    name: '战锤',
    kind: 'melee',

    fireMode: 'semi',
    magazineSize: 8,
    totalAmmo: 8,
    reloadTime: 0,

    damage: 40,
    fireInterval: 560,
    bulletSpeed: 0,
    bulletCount: 1,
    bulletSpread: 0,
    knockback: 16,

    recoilVertical: 0,
    recoilHorizontal: 0,
    recoilRecoveryRate: 0,

    spreadBase: 0,
    spreadMax: 0,
    spreadIncrement: 0,
    spreadRecoveryRate: 0,

    hasDamageFalloff: false,
    noFalloffDistance: 100,
    maxFalloffDistance: 200,
    damageMinRatio: 1.0,

    hitStunDuration: 150,
    flashDuration: 150,
  },
};

/** 获取武器攻击配置 */
export function getWeaponAttackConfig(type: string): WeaponAttackConfig {
  return WEAPON_ATTACK_CONFIGS[type] || WEAPON_ATTACK_CONFIGS['fist'];
}

/** 所有枪械类型列表（6款） */
export const GUN_TYPES = ['pistol', 'smg', 'shotgun', 'rifle', 'sniper', 'launcher'];

/** 换弹系统配置常量 */
export const RELOAD_CONFIG = {
  /** 换弹按键（R键） */
  reloadKey: 'r',
  /** 换弹进度条显示时长（毫秒） */
  reloadProgressDisplayTime: 300,
  /** 换弹完成后的上膛时间（毫秒，部分武器需要） */
  chamberTime: 100,
};

/** 空仓提示配置 */
export const EMPTY_MAG_CONFIG = {
  /** 空仓音效预留（后续添加） */
  soundEnabled: false,
  /** 空仓视觉反馈：卡壳动画时长（毫秒） */
  visualFeedbackTime: 200,
  /** 空仓后自动触发换弹的延迟（毫秒） */
  autoReloadDelay: 500,
};