/**
 * 皮肤系统配置
 * 
 * 功能：
 * 1. 8款免费基础纯色皮肤
 * 2. 6款付费装饰皮肤（带配件）
 * 3. 支持装饰配件系统
 */

// ========== 皮肤档次定义 ==========

export type SkinTier = 'free' | 'paid';

// ========== 装饰配件类型 ==========

export type DecorationType = 
  | 'horn'        // 恶魔角
  | 'halo'        // 天使光环
  | 'crown'       // 皇冠
  | 'hoodie'      // 帽衫
  | 'ninja'       // 忍者面罩
  | 'headband'    // 忍者头带
  | 'rabbit_ear'  // 兔耳
  | 'wing';       // 翅膀

export type DecorationPosition = 'head' | 'back' | 'face';

// ========== 装饰配件接口 ==========

export interface Decoration {
  /** 配件类型 */
  type: DecorationType;
  /** 配件位置 */
  position: DecorationPosition;
  /** 配件颜色 */
  color: number;
  /** X偏移（相对于火柴人中心） */
  offsetX?: number;
  /** Y偏移（相对于火柴人中心） */
  offsetY?: number;
}

// ========== 皮肤配置接口 ==========

export interface SkinConfig {
  /** 皮肤唯一ID（兼容Renderer.ts的id字段） */
  id: string;
  /** 皮肤唯一ID（同id，用于服务端同步） */
  skinId: string;
  /** 皮肤名称 */
  name: string;
  /** 皮肤类型（免费/付费） */
  type: SkinTier;
  /** 皮肤档次（基础/高级） */
  tier: 'free' | 'paid'; // 兼容Renderer.ts的类型判断
  /** 价格（付费皮肤，单位：虚拟币） */
  price?: number;
  /** 基础颜色 */
  baseColor: number;
  /** 颜色对象（兼容Renderer.ts） */
  colors: {
    primary: number;
    glow?: number;
  };
  /** 特效配置（兼容Renderer.ts） */
  effects: {
    type: 'none' | 'neon_glow' | 'particle_trail' | 'flame';
    particleCount?: number;
    particleSize?: number;
    glowIntensity?: number;
  };
  /** 装饰配件列表 */
  decorations: Decoration[];
  /** 是否已解锁（默认false，后续对接支付系统） */
  unlocked: boolean;
  /** 描述 */
  description: string;
}

// ========== 免费基础皮肤（8款纯色） ==========

export const FREE_SKINS: SkinConfig[] = [
  {
    id: 'free_red',
    skinId: 'free_red',
    name: '红色',
    type: 'free',
    tier: 'free',
    price: 0,
    baseColor: 0xFF4D4D,
    colors: {
      primary: 0xFF4D4D,
      glow: undefined,
    },
    effects: {
      type: 'none',
      particleCount: undefined,
      particleSize: undefined,
      glowIntensity: undefined,
    },
    decorations: [],
    unlocked: true,
    description: '经典红色火柴人',
  },
  {
    id: 'free_orange',
    skinId: 'free_orange',
    name: '橙色',
    type: 'free',
    tier: 'free',
    price: 0,
    baseColor: 0xFF9F1C,
    colors: {
      primary: 0xFF9F1C,
      glow: undefined,
    },
    effects: {
      type: 'none',
      particleCount: undefined,
      particleSize: undefined,
      glowIntensity: undefined,
    },
    decorations: [],
    unlocked: true,
    description: '活力橙色火柴人',
  },
  {
    id: 'free_yellow',
    skinId: 'free_yellow',
    name: '黄色',
    type: 'free',
    tier: 'free',
    price: 0,
    baseColor: 0xFFD23F,
    colors: {
      primary: 0xFFD23F,
      glow: undefined,
    },
    effects: {
      type: 'none',
      particleCount: undefined,
      particleSize: undefined,
      glowIntensity: undefined,
    },
    decorations: [],
    unlocked: true,
    description: '明亮黄色火柴人',
  },
  {
    id: 'free_green',
    skinId: 'free_green',
    name: '绿色',
    type: 'free',
    tier: 'free',
    price: 0,
    baseColor: 0x3DDC84,
    colors: {
      primary: 0x3DDC84,
      glow: undefined,
    },
    effects: {
      type: 'none',
      particleCount: undefined,
      particleSize: undefined,
      glowIntensity: undefined,
    },
    decorations: [],
    unlocked: true,
    description: '清新绿色火柴人',
  },
  {
    id: 'free_cyan',
    skinId: 'free_cyan',
    name: '青色',
    type: 'free',
    tier: 'free',
    price: 0,
    baseColor: 0x00C2CB,
    colors: {
      primary: 0x00C2CB,
      glow: undefined,
    },
    effects: {
      type: 'none',
      particleCount: undefined,
      particleSize: undefined,
      glowIntensity: undefined,
    },
    decorations: [],
    unlocked: true,
    description: '冷静青色火柴人',
  },
  {
    id: 'free_blue',
    skinId: 'free_blue',
    name: '蓝色',
    type: 'free',
    tier: 'free',
    price: 0,
    baseColor: 0x3A86FF,
    colors: {
      primary: 0x3A86FF,
      glow: undefined,
    },
    effects: {
      type: 'none',
      particleCount: undefined,
      particleSize: undefined,
      glowIntensity: undefined,
    },
    decorations: [],
    unlocked: true,
    description: '沉稳蓝色火柴人',
  },
  {
    id: 'free_purple',
    skinId: 'free_purple',
    name: '紫色',
    type: 'free',
    tier: 'free',
    price: 0,
    baseColor: 0x9B5DE5,
    colors: {
      primary: 0x9B5DE5,
      glow: undefined,
    },
    effects: {
      type: 'none',
      particleCount: undefined,
      particleSize: undefined,
      glowIntensity: undefined,
    },
    decorations: [],
    unlocked: true,
    description: '神秘紫色火柴人',
  },
  {
    id: 'free_white',
    skinId: 'free_white',
    name: '白色',
    type: 'free',
    tier: 'free',
    price: 0,
    baseColor: 0xFFFFFF,
    colors: {
      primary: 0xFFFFFF,
      glow: undefined,
    },
    effects: {
      type: 'none',
      particleCount: undefined,
      particleSize: undefined,
      glowIntensity: undefined,
    },
    decorations: [],
    unlocked: true,
    description: '纯净白色火柴人',
  },
];

// ========== 付费装饰皮肤（6款） ==========

export const PAID_SKINS: SkinConfig[] = [
  {
    id: 'paid_demon',
    skinId: 'paid_demon',
    name: '恶魔款',
    type: 'paid',
    tier: 'paid',
    price: 0, // 暂时免费
    baseColor: 0xFF4D4D, // 红色基础
    colors: {
      primary: 0xFF4D4D,
      glow: 0xFF0000,
    },
    effects: {
      type: 'neon_glow',
      particleCount: 3,
      particleSize: 4,
      glowIntensity: 0.3,
    },
    decorations: [
      {
        type: 'horn',
        position: 'head',
        color: 0x8B0000, // 深红色恶魔角，避免和背景撞色
        offsetX: 0,
        offsetY: -8, // 头顶位置（相对于头部中心）
      },
      {
        type: 'wing',
        position: 'back',
        color: 0x8B0000, // 深红色恶魔翅膀
        offsetX: 0,
        offsetY: -25, // 背部位置
      },
    ],
    unlocked: true, // 暂时免费，后续对接支付
    description: '红色火柴人+深红恶魔弯角+背后恶魔翅膀',
  },
  {
    id: 'paid_angel',
    skinId: 'paid_angel',
    name: '天使款',
    type: 'paid',
    tier: 'paid',
    price: 0, // 暂时免费
    baseColor: 0xFFFFFF, // 白色基础
    colors: {
      primary: 0xFFFFFF,
      glow: 0xFFD700,
    },
    effects: {
      type: 'neon_glow',
      particleCount: 5,
      particleSize: 3,
      glowIntensity: 0.2,
    },
    decorations: [
      {
        type: 'halo',
        position: 'head',
        color: 0xFFD700, // 金色光环，更显眼
        offsetX: 0,
        offsetY: -12, // 头顶上方（相对于头部中心）
      },
      {
        type: 'wing',
        position: 'back',
        color: 0xE8E8E8, // 柔白色天使翅膀
        offsetX: 0,
        offsetY: -25, // 背部位置
      },
    ],
    unlocked: true, // 暂时免费，后续对接支付
    description: '白色火柴人+头顶金色光环+背后天使翅膀',
  },
  {
    id: 'paid_crown',
    skinId: 'paid_crown',
    name: '皇冠款',
    type: 'paid',
    tier: 'paid',
    price: 0, // 暂时免费
    baseColor: 0xFFD700, // 金色基础
    colors: {
      primary: 0xFFD700,
      glow: 0xFFAA00,
    },
    effects: {
      type: 'neon_glow',
      particleCount: 2,
      particleSize: 5,
      glowIntensity: 0.25,
    },
    decorations: [
      {
        type: 'crown',
        position: 'head',
        color: 0xFFD700, // 金色皇冠
        offsetX: 0,
        offsetY: -10, // 头顶位置（相对于头部中心）
      },
    ],
    unlocked: true, // 暂时免费，后续对接支付
    description: '金色火柴人+头顶金色皇冠',
  },
  {
    id: 'paid_hoodie',
    skinId: 'paid_hoodie',
    name: '帽衫款',
    type: 'paid',
    tier: 'paid',
    price: 0, // 暂时免费
    baseColor: 0x2A2A2A, // 黑色基础
    colors: {
      primary: 0x2A2A2A,
      glow: undefined,
    },
    effects: {
      type: 'none',
      particleCount: undefined,
      particleSize: undefined,
      glowIntensity: undefined,
    },
    decorations: [
      {
        type: 'hoodie',
        position: 'head',
        color: 0x1A1A1A, // 深黑色帽衫
        offsetX: 0,
        offsetY: -2, // 头部位置（帽檐在头顶）
      },
    ],
    unlocked: true, // 暂时免费，后续对接支付
    description: '黑色火柴人+连帽衫帽子',
  },
  {
    id: 'paid_ninja',
    skinId: 'paid_ninja',
    name: '忍者款',
    type: 'paid',
    tier: 'paid',
    price: 0, // 暂时免费
    baseColor: 0x1A3A5C, // 深蓝色基础
    colors: {
      primary: 0x1A3A5C,
      glow: undefined,
    },
    effects: {
      type: 'none',
      particleCount: undefined,
      particleSize: undefined,
      glowIntensity: undefined,
    },
    decorations: [
      {
        type: 'ninja',
        position: 'face',
        color: 0x1A1A1A, // 黑色面罩
        offsetX: 0,
        offsetY: 0, // 面部位置
      },
      {
        type: 'headband',
        position: 'head',
        color: 0xFF0000, // 红色头带，更显眼
        offsetX: 0,
        offsetY: -8, // 头顶位置
      },
    ],
    unlocked: true, // 暂时免费，后续对接支付
    description: '深蓝色火柴人+忍者面罩+红色头带',
  },
  {
    id: 'paid_rabbit',
    skinId: 'paid_rabbit',
    name: '兔耳款',
    type: 'paid',
    tier: 'paid',
    price: 0, // 暂时免费
    baseColor: 0xFFB6C1, // 粉色基础
    colors: {
      primary: 0xFFB6C1,
      glow: 0xFF69B4,
    },
    effects: {
      type: 'neon_glow',
      particleCount: 2,
      particleSize: 3,
      glowIntensity: 0.15,
    },
    decorations: [
      {
        type: 'rabbit_ear',
        position: 'head',
        color: 0xFFB6C1, // 粉色兔耳
        offsetX: 0,
        offsetY: -8, // 头顶位置（相对于头部中心）
      },
    ],
    unlocked: true, // 暂时免费，后续对接支付
    description: '粉色火柴人+头顶兔耳朵',
  },
];

// ========== 所有皮肤列表 ==========

export const ALL_SKINS: SkinConfig[] = [...FREE_SKINS, ...PAID_SKINS];

// ========== 皮肤ID映射 ==========

export const SKIN_ID_MAP: Record<string, SkinConfig> = Object.fromEntries(
  ALL_SKINS.map(skin => [skin.skinId, skin])
);

// ========== 皮肤系统配置 ==========

export const SKIN_SYSTEM_CONFIG = {
  /** 默认皮肤ID */
  defaultSkinId: 'free_red',
  /** 低端设备可关闭皮肤特效 */
  allowDisableEffects: true,
  /** 特效强度上限（防止遮挡） */
  maxEffectIntensity: 1.0,
} as const;