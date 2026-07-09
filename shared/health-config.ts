/**
 * 血量系统配置 - 测试环境专用
 * 
 * 功能：
 * 1. 将原有的「一碰即死」改为血量制
 * 2. 保留边界坠落、触碰尖刺的即死惩罚
 * 3. 武器攻击改为扣血机制
 */

// ========== 血量基础配置 ==========

export const HEALTH_CONFIG = {
  /** 所有角色初始最大血量（统一值，无角色属性差异） */
  maxHealth: 100,

  /** 受击无敌帧持续时间（ms），防止同一帧多次判定重复扣血 */
  invincibleFrameDuration: 100,

  /** 血条显示参数（位置规范：昵称→血条→角色头部） */
  healthBar: {
    /** 血条宽度（略宽于头部16px） */
    width: 32,
    /** 血条高度 */
    height: 4,
    /** 血条与角色头顶距离（头顶上方12px） */
    offsetY: -58, // -46 - 12（头顶在-46，血条在-58）
    /** 血条背景色 */
    bgColor: 0x333333,
    /** 满血颜色（绿色） */
    fullColor: 0x3ddc84,
    /** 半血颜色（黄色，血量50-30） */
    halfColor: 0xffd23f,
    /** 低血量颜色（红色，血量<30） */
    lowColor: 0xff4d4d,
    /** 血量阈值：半血 */
    halfThreshold: 50,
    /** 血量阈值：低血量 */
    lowThreshold: 30,
  },

  /** 复活配置 */
  respawn: {
    /** 复活延迟时间（ms） */
    delay: 2500,
    /** 复活后血量回满 */
    fullHealthOnRespawn: true,
    /** 复活后无敌时间（ms） */
    invincibleAfterRespawn: 2000,
  },

  /** 即死规则（不扣血流程，直接死亡） */
  instantDeath: {
    /** 掉出地图边界 */
    fallOffMap: true,
    /** 触碰底部尖刺 */
    bottomSpikes: true,
    /** 触碰侧边尖刺 */
    sideSpikes: true,
    /** 触碰顶部尖刺 */
    topSpikes: true,
  },

  /** 结算数据统计 */
  stats: {
    /** 新增：造成总伤害统计 */
    trackDamageDealt: true,
    /** 新增：受到总伤害统计 */
    trackDamageReceived: true,
  },
} as const;

// ========== 武器伤害配置（服务端权威判定） ==========

export const WEAPON_DAMAGE_CONFIG = {
  /** 拳头：命中一次伤害10点，攻速最快 */
  fist: {
    damage: 10,
    knockback: 4,
    description: '拳头攻击，伤害低但攻速快',
  },

  /** 短剑：命中一次伤害20点，攻速中等 */
  sword: {
    damage: 20,
    knockback: 6,
    description: '短剑挥砍，伤害中等',
  },

  /** 战锤：命中一次伤害40点，攻速慢，范围大，附带击退 */
  hammer: {
    damage: 40,
    knockback: 16,
    description: '战锤砸击，伤害高，范围大，强击退',
  },

  /** 手枪：子弹命中一次伤害15点，射速中等 */
  pistol: {
    damage: 15,
    knockback: 4,
    description: '手枪射击，伤害中等',
  },

  /** 霰弹枪：单颗弹丸伤害12点，全中5颗共60点伤害，近距离爆发最高 */
  shotgun: {
    damagePerPellet: 12,
    pelletCount: 5,
    maxDamage: 60,
    knockback: 8,
    description: '霰弹枪散射，近距离爆发最高',
  },

  /** 手雷爆炸：中心伤害60点，边缘伤害20点，距离越近伤害越高 */
  grenade: {
    centerDamage: 60,
    edgeDamage: 20,
    knockback: 10,
    /** 爆炸半径（像素） */
    explosionRadius: 120,
    description: '手雷爆炸，中心高伤害，边缘低伤害',
  },
} as const;

// ========== 击退效果配置 ==========

export const KNOCKBACK_CONFIG = {
  /** 击退力度系数 */
  forceMultiplier: 0.15,
  /** 击退向上分量 */
  upwardComponent: 0.3,
  /** 战锤特殊击退（更强） */
  hammerMultiplier: 0.25,
} as const;

export type WeaponDamageKey = keyof typeof WEAPON_DAMAGE_CONFIG;