/**
 * 枪械配置 - 6款造型差异明显的枪械
 * 
 * 所有枪械统一为侧视视角，线条粗细与火柴人肢体匹配
 * 纯色块+线条组合，无复杂纹理，辨识度优先
 * 
 * 服务端仅同步武器ID与数值，所有渲染逻辑在客户端执行
 */

/** 枪械类型 */
export type GunType =
  | 'pistol'      // 手枪 - 小巧紧凑，单手持握
  | 'smg'         // 冲锋枪 - 长弹匣，射速快
  | 'shotgun'     // 霰弹枪 - 粗枪管，厚重感
  | 'rifle'       // 突击步枪 - 弧形弹匣，标准长度
  | 'sniper'      // 狙击枪 - 超长枪管+瞄准镜
  | 'launcher';   // 榴弹发射器 - 大口径，短粗造型

/** 枪械配置 */
export interface GunConfig {
  type: GunType;
  name: string;
  damage: number;
  ammo: number;           // 弹药容量，-1表示无限（拳头）
  bulletSpeed: number;    // 子弹速度
  cooldown: number;       // 攻击冷却 ms
  knockback: number;
  projectileCount?: number; // 霰弹枪散射数量
  spread?: number;        // 散射角度弧度
  
  // ===== 视觉配置 =====
  /** 枪身主色调 */
  bodyColor: number;
  /** 弹匣/配件颜色 */
  accentColor: number;
  /** 瞄准镜颜色（狙击枪专用） */
  scopeColor?: number;
  
  /** 枪身长度（像素） */
  length: number;
  /** 枪身高度（像素） */
  height: number;
  
  /** 持握方式：single单手，dual双手 */
  gripType: 'single' | 'dual';
  /** 前手位置（相对于枪尾，0-1） */
  frontHandPos: number;
  /** 后手位置（相对于枪尾，0-1） */
  backHandPos: number;
  
  /** 后坐力幅度（像素） */
  recoil: number;
  /** 枪口火焰大小 */
  muzzleFlashSize: number;
  /** 子弹拖尾宽度 */
  bulletTrailWidth: number;
  /** 子弹拖尾长度 */
  bulletTrailLength: number;
  
  /** 地面展示发光颜色 */
  glowColor: number;
  /** 描述（用于调试） */
  description: string;
}

/**
 * 6款枪械完整配置
 * 
 * 设计原则：
 * 1. 造型特征突出，玩家一眼能识别武器类型
 * 2. 尺寸差异明显（手枪最小，狙击枪最长）
 * 3. 配色区分度高，避免视觉混淆
 */
export const GUN_CONFIGS: Record<GunType, GunConfig> = {
  // ===== 1. 手枪 =====
  // 造型特征：整体小巧，短枪管、紧凑型握把，单手持握尺寸
  // 配色：深灰枪身 + 黑色枪管
  // 识别点：短、小、轻便
  pistol: {
    type: 'pistol',
    name: '手枪',
    damage: 15,
    ammo: 12,
    bulletSpeed: 14,
    cooldown: 380,
    knockback: 4,
    
    bodyColor: 0x404040,     // 深灰枪身
    accentColor: 0x1A1A1A,   // 黑色枪管
    
    length: 28,              // 最短的枪
    height: 16,
    
    gripType: 'single',      // 单手持握
    frontHandPos: 0.3,       // 前手位置（握把）
    backHandPos: 0.3,        // 后手位置（同握把）
    
    recoil: 3,
    muzzleFlashSize: 8,
    bulletTrailWidth: 2,
    bulletTrailLength: 40,
    
    glowColor: 0x404040,
    description: '短枪管+紧凑握把，最小最轻便',
  },
  
  // ===== 2. 冲锋枪 =====
  // 造型特征：比手枪略长，直弹匣在握把前方，枪身细长呈长条状
  // 配色：黑色枪身 + 深灰弹匣
  // 识别点：长弹匣、枪身细长，射速快的视觉感
  smg: {
    type: 'smg',
    name: '冲锋枪',
    damage: 10,
    ammo: 30,
    bulletSpeed: 12,
    cooldown: 120,           // 射速最快
    knockback: 2,
    
    bodyColor: 0x1A1A1A,     // 黑色枪身
    accentColor: 0x404040,   // 深灰弹匣
    
    length: 45,
    height: 18,
    
    gripType: 'dual',        // 双手持握
    frontHandPos: 0.45,      // 前手托护木
    backHandPos: 0.2,        // 后手握握把
    
    recoil: 2,
    muzzleFlashSize: 10,
    bulletTrailWidth: 2,
    bulletTrailLength: 30,
    
    glowColor: 0x1A1A1A,
    description: '直弹匣+细长枪身，射速快',
  },
  
  // ===== 3. 霰弹枪 =====
  // 造型特征：粗长枪管、泵动护木、管状弹仓，枪身粗壮厚重
  // 配色：深棕枪托 + 黑色枪管 + 金属灰护木
  // 识别点：粗枪管、大体积，厚重感强
  shotgun: {
    type: 'shotgun',
    name: '霰弹枪',
    damage: 12,              // 单颗弹丸12点，5颗全中60点
    ammo: 6,
    bulletSpeed: 11,
    cooldown: 720,
    knockback: 8,
    projectileCount: 5,      // 5颗弹丸散射
    spread: 0.35,            // 散射角度
    
    bodyColor: 0x2D1B0E,     // 深棕枪托
    accentColor: 0x1A1A1A,   // 黑色枪管
    
    length: 52,
    height: 22,              // 粗壮
    
    gripType: 'dual',
    frontHandPos: 0.55,      // 前手泵动护木
    backHandPos: 0.18,       // 后手枪托握把
    
    recoil: 8,
    muzzleFlashSize: 18,     // 最大枪火
    bulletTrailWidth: 3,
    bulletTrailLength: 20,
    
    glowColor: 0x2D1B0E,
    description: '粗枪管+泵动护木，厚重感',
  },
  
  // ===== 4. 突击步枪 =====
  // 造型特征：中等长度，弧形弹匣在握把前方，带前护木
  // 配色：军绿色枪身 + 黑色弹匣与枪管
  // 识别点：弧形弹匣、标准步枪长度，辨识度极高
  rifle: {
    type: 'rifle',
    name: '突击步枪',
    damage: 18,
    ammo: 25,
    bulletSpeed: 15,
    cooldown: 200,
    knockback: 4,
    
    bodyColor: 0x3D5C3D,     // 军绿色枪身
    accentColor: 0x1A1A1A,   // 黑色弹匣枪管
    
    length: 58,
    height: 20,
    
    gripType: 'dual',
    frontHandPos: 0.5,       // 前手护木
    backHandPos: 0.2,        // 后手握把
    
    recoil: 4,
    muzzleFlashSize: 12,
    bulletTrailWidth: 3,
    bulletTrailLength: 50,
    
    glowColor: 0x3D5C3D,
    description: '弧形弹匣+标准长度，辨识度高',
  },
  
  // ===== 5. 狙击枪 =====
  // 造型特征：超长枪管、枪身修长，带瞄准镜，整体最长的武器
  // 配色：黑色枪身 + 银色瞄准镜 + 深色枪托
  // 识别点：超长枪管+瞄准镜，外形最特殊
  sniper: {
    type: 'sniper',
    name: '狙击枪',
    damage: 50,              // 高伤害单发
    ammo: 5,
    bulletSpeed: 25,         // 子弹最快
    cooldown: 1200,          // 冷却最长
    knockback: 6,
    
    bodyColor: 0x1A1A1A,     // 黑色枪身
    accentColor: 0x0D0D0D,   // 深色枪托
    scopeColor: 0xC0C0C0,    // 银色瞄准镜
    
    length: 72,              // 最长的枪
    height: 18,              // 纤细
    
    gripType: 'dual',
    frontHandPos: 0.6,       // 前手远端托枪管
    backHandPos: 0.15,       // 后手枪托握把
    
    recoil: 10,              // 最大后坐力
    muzzleFlashSize: 14,
    bulletTrailWidth: 4,     // 粗长拖尾
    bulletTrailLength: 80,
    
    glowColor: 0xC0C0C0,     // 银色发光
    description: '超长枪管+瞄准镜，最特殊',
  },
  
  // ===== 6. 榴弹发射器 =====
  // 造型特征：短粗枪管、大口径，转轮式弹仓，枪口口径明显大于其他枪
  // 配色：深灰枪身 + 橙色弹仓标识
  // 识别点：大口径、短粗造型，和长枪完全区分
  launcher: {
    type: 'launcher',
    name: '榴弹发射器',
    damage: 60,              // 榴弹爆炸伤害
    ammo: 4,
    bulletSpeed: 8,          // 较慢，抛物线
    cooldown: 1500,
    knockback: 12,
    
    bodyColor: 0x404040,     // 深灰枪身
    accentColor: 0xFF6B00,   // 橙色弹仓标识
    
    length: 38,              // 较短
    height: 26,              // 最粗
    
    gripType: 'dual',
    frontHandPos: 0.4,       // 前手托粗枪管
    backHandPos: 0.2,        // 后手握把
    
    recoil: 6,
    muzzleFlashSize: 20,     // 最大枪火
    bulletTrailWidth: 6,     // 榴弹最粗
    bulletTrailLength: 0,    // 榴弹无拖尾，显示旋转弹头
    
    glowColor: 0xFF6B00,     // 橙色发光
    description: '大口径+短粗造型+橙色标识',
  },
};

/** 默认武器（拳头） */
export const FIST_CONFIG: GunConfig = {
  type: 'pistol' as GunType, // 暂用 pistol 类型占位，实际拳头无枪械
  name: '拳头',
  damage: 10,
  ammo: -1,
  bulletSpeed: 0,
  cooldown: 360,
  knockback: 4,
  
  bodyColor: 0xFF4D4D,
  accentColor: 0xFF4D4D,
  
  length: 0,
  height: 0,
  
  gripType: 'single',
  frontHandPos: 0,
  backHandPos: 0,
  
  recoil: 0,
  muzzleFlashSize: 0,
  bulletTrailWidth: 0,
  bulletTrailLength: 0,
  
  glowColor: 0xFF4D4D,
  description: '默认近战武器',
};

/** 获取枪械配置 */
export function getGunConfig(type: GunType): GunConfig {
  return GUN_CONFIGS[type] || FIST_CONFIG;
}

/** 所有枪械类型列表 */
export const GUN_TYPES: GunType[] = ['pistol', 'smg', 'shotgun', 'rifle', 'sniper', 'launcher'];