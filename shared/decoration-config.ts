/**
 * 装饰配件皮肤体系配置
 * 
 * 功能：
 * 1. 定义装饰配件配置（头饰、背部装饰、特效）
 * 2. 定义皮肤装饰列表（普通档和特效档）
 * 3. 装饰配件跟随肢体运动
 */

// ========== 装饰配件配置接口 ==========

/** 装饰配件类型 */
export type DecorationType = 'head' | 'back' | 'effect';

/** 装饰配件配置 */
export interface DecorationConfig {
  /** 装饰ID */
  id: string;
  /** 装饰名称 */
  name: string;
  /** 装饰类型 */
  type: DecorationType;
  /** 装饰位置偏移X（相对于跟随点） */
  offsetX: number;
  /** 装饰位置偏移Y（相对于跟随点） */
  offsetY: number;
  /** 装饰尺寸 */
  size: number;
  /** 主颜色 */
  color: number;
  /** 辅助颜色（多色装饰） */
  secondaryColor?: number;
  /** 透明度 */
  alpha?: number;
  /** 装饰形状数据（自定义绘制参数） */
  shapeData?: DecorationShapeData;
  /** 是否动态动画（如翅膀扇动） */
  animated?: boolean;
  /** 动画周期（ms） */
  animationCycle?: number;
  /** 动画幅度 */
  animationRange?: number;
}

/** 装饰形状数据（自定义绘制参数） */
export interface DecorationShapeData {
  /** 形状类型 */
  shape: 'circle' | 'rect' | 'triangle' | 'poly' | 'arc' | 'custom';
  /** 自定义绘制路径点（多边形） */
  points?: Array<{ x: number; y: number }>;
  /** 线条宽度（线条类装饰） */
  lineWidth?: number;
  /** 是否填充 */
  fill?: boolean;
  /** 是否描边 */
  stroke?: boolean;
  /** 描边颜色 */
  strokeColor?: number;
}

/** 装饰皮肤配置 */
export interface DecorationSkin {
  /** 皮肤ID */
  id: string;
  /** 皮肤名称 */
  name: string;
  /** 皮肤档次：普通档/特效档 */
  tier: 'normal' | 'special';
  /** 包含的装饰配件ID列表 */
  decorations: string[];
  /** 皮肤描述 */
  description?: string;
  /** 价格（虚拟货币） */
  price?: number;
  /** 是否解锁（默认解锁） */
  unlocked?: boolean;
}

// ========== 头饰装饰配置 ==========

export const HEAD_DECORATIONS: Record<string, DecorationConfig> = {
  // ========== 恶魔角（红色尖角） ==========
  
  demon_horns: {
    id: 'demon_horns',
    name: '恶魔角',
    type: 'head',
    offsetX: 0,
    offsetY: -8,
    size: 8,
    color: 0xff3333,
    secondaryColor: 0x660000,
    alpha: 1,
    shapeData: {
      shape: 'custom',
      points: [
        { x: -6, y: 0 },
        { x: -3, y: -10 },
        { x: -2, y: -12 },
        { x: 0, y: -8 },
      ],
    },
    animated: false,
  },
  
  // ========== 天使光环（金色圆环） ==========
  
  angel_ring: {
    id: 'angel_ring',
    name: '天使光环',
    type: 'head',
    offsetX: 0,
    offsetY: -16,
    size: 12,
    color: 0xffd700,
    alpha: 0.8,
    shapeData: {
      shape: 'arc',
      lineWidth: 2,
      fill: false,
      stroke: true,
      strokeColor: 0xffd700,
    },
    animated: true,
    animationCycle: 1000,
    animationRange: Math.PI * 0.1,
  },
  
  // ========== 棒球帽（蓝色帽子） ==========
  
  baseball_cap: {
    id: 'baseball_cap',
    name: '棒球帽',
    type: 'head',
    offsetX: 0,
    offsetY: -4,
    size: 10,
    color: 0x3a86ff,
    secondaryColor: 0x1a1a1a,
    alpha: 1,
    shapeData: {
      shape: 'custom',
      points: [
        { x: -8, y: -2 },
        { x: -8, y: -6 },
        { x: 8, y: -6 },
        { x: 8, y: -2 },
        { x: 12, y: -2 },
        { x: 14, y: 0 },
        { x: 10, y: 0 },
      ],
    },
    animated: false,
  },
  
  // ========== 皇冠（金色皇冠） ==========
  
  crown: {
    id: 'crown',
    name: '皇冠',
    type: 'head',
    offsetX: 0,
    offsetY: -12,
    size: 10,
    color: 0xffd700,
    secondaryColor: 0xff6600,
    alpha: 1,
    shapeData: {
      shape: 'custom',
      points: [
        { x: -8, y: 0 },
        { x: -6, y: -6 },
        { x: -4, y: -3 },
        { x: 0, y: -8 },
        { x: 4, y: -3 },
        { x: 6, y: -6 },
        { x: 8, y: 0 },
      ],
    },
    animated: false,
  },
  
  // ==========忍者头巾（黑色头巾） ==========
  
  ninja_mask: {
    id: 'ninja_mask',
    name: '忍者头巾',
    type: 'head',
    offsetX: 0,
    offsetY: -6,
    size: 8,
    color: 0x1a1a1a,
    secondaryColor: 0xff0000,
    alpha: 1,
    shapeData: {
      shape: 'custom',
      points: [
        { x: -10, y: 2 },
        { x: -10, y: -4 },
        { x: 10, y: -4 },
        { x: 10, y: 2 },
        { x: 6, y: 4 },
        { x: -6, y: 4 },
      ],
    },
    animated: false,
  },
  
  // ========== 魔法师帽（紫色尖帽） ==========
  
  wizard_hat: {
    id: 'wizard_hat',
    name: '魔法师帽',
    type: 'head',
    offsetX: 0,
    offsetY: -10,
    size: 14,
    color: 0x9b5de5,
    secondaryColor: 0xffd700,
    alpha: 1,
    shapeData: {
      shape: 'custom',
      points: [
        { x: -8, y: 0 },
        { x: -6, y: -4 },
        { x: 0, y: -16 },
        { x: 6, y: -4 },
        { x: 8, y: 0 },
      ],
    },
    animated: false,
  },
};

// ========== 背部装饰配置 ==========

export const BACK_DECORATIONS: Record<string, DecorationConfig> = {
  // ========== 恶魔翅膀（红色尖翼） ==========
  
  demon_wings: {
    id: 'demon_wings',
    name: '恶魔翅膀',
    type: 'back',
    offsetX: 0,
    offsetY: -25,
    size: 16,
    color: 0xff3333,
    secondaryColor: 0x660000,
    alpha: 0.9,
    shapeData: {
      shape: 'custom',
      points: [
        // 左翼
        { x: -4, y: 0 },
        { x: -20, y: -8 },
        { x: -16, y: 0 },
        { x: -20, y: 8 },
        { x: -4, y: 4 },
        // 右翼
        { x: 4, y: 0 },
        { x: 20, y: -8 },
        { x: 16, y: 0 },
        { x: 20, y: 8 },
        { x: 4, y: 4 },
      ],
    },
    animated: true,
    animationCycle: 600,
    animationRange: Math.PI * 0.15,
  },
  
  // ========== 天使翅膀（白色羽翼） ==========
  
  angel_wings: {
    id: 'angel_wings',
    name: '天使翅膀',
    type: 'back',
    offsetX: 0,
    offsetY: -25,
    size: 18,
    color: 0xffffff,
    secondaryColor: 0xcccccc,
    alpha: 0.85,
    shapeData: {
      shape: 'custom',
      points: [
        // 左翼（羽翼造型）
        { x: -4, y: 0 },
        { x: -22, y: -6 },
        { x: -18, y: 0 },
        { x: -22, y: 6 },
        { x: -4, y: 3 },
        // 右翼
        { x: 4, y: 0 },
        { x: 22, y: -6 },
        { x: 18, y: 0 },
        { x: 22, y: 6 },
        { x: 4, y: 3 },
      ],
    },
    animated: true,
    animationCycle: 800,
    animationRange: Math.PI * 0.1,
  },
  
  // ========== 机械背包（蓝色科技背包） ==========
  
  tech_pack: {
    id: 'tech_pack',
    name: '机械背包',
    type: 'back',
    offsetX: 0,
    offsetY: -24,
    size: 10,
    color: 0x3a86ff,
    secondaryColor: 0x00c2cb,
    alpha: 1,
    shapeData: {
      shape: 'rect',
      fill: true,
      stroke: true,
      strokeColor: 0x1a1a1a,
    },
    animated: false,
  },
  
  // ========== 披风（红色披风） ==========
  
  cape: {
    id: 'cape',
    name: '披风',
    type: 'back',
    offsetX: 0,
    offsetY: -24,
    size: 14,
    color: 0xff4d4d,
    secondaryColor: 0x660000,
    alpha: 0.9,
    shapeData: {
      shape: 'custom',
      points: [
        { x: -6, y: 0 },
        { x: -8, y: 12 },
        { x: 0, y: 16 },
        { x: 8, y: 12 },
        { x: 6, y: 0 },
      ],
    },
    animated: true,
    animationCycle: 400,
    animationRange: Math.PI * 0.08,
  },
};

// ========== 特效装饰配置 ==========

export const EFFECT_DECORATIONS: Record<string, DecorationConfig> = {
  // ========== 火焰足迹（橙色火焰特效） ==========
  
  flame_footprint: {
    id: 'flame_footprint',
    name: '火焰足迹',
    type: 'effect',
    offsetX: 0,
    offsetY: -2,
    size: 6,
    color: 0xff6600,
    secondaryColor: 0xffdd44,
    alpha: 0.7,
    animated: true,
    animationCycle: 200,
    animationRange: 0.5,
  },
  
  // ========== 冰霜足迹（蓝色冰霜特效） ==========
  
  frost_footprint: {
    id: 'frost_footprint',
    name: '冰霜足迹',
    type: 'effect',
    offsetX: 0,
    offsetY: -2,
    size: 6,
    color: 0x00c2cb,
    secondaryColor: 0xffffff,
    alpha: 0.7,
    animated: true,
    animationCycle: 200,
    animationRange: 0.3,
  },
  
  // ========== 头顶气泡（社交气泡特效） ==========
  
  head_bubble: {
    id: 'head_bubble',
    name: '头顶气泡',
    type: 'effect',
    offsetX: 8,
    offsetY: -40,
    size: 12,
    color: 0xffffff,
    secondaryColor: 0xcccccc,
    alpha: 0.6,
    shapeData: {
      shape: 'arc',
      fill: true,
      stroke: true,
      strokeColor: 0xaaaaaa,
    },
    animated: true,
    animationCycle: 1000,
    animationRange: Math.PI * 0.05,
  },
  
  // ========== 闪电光环（特效档专属） ==========
  
  lightning_aura: {
    id: 'lightning_aura',
    name: '闪电光环',
    type: 'effect',
    offsetX: 0,
    offsetY: -23,
    size: 28,
    color: 0xffdd44,
    secondaryColor: 0x3a86ff,
    alpha: 0.5,
    animated: true,
    animationCycle: 150,
    animationRange: Math.PI * 0.2,
  },
  
  // ========== 火焰光环（特效档专属） ==========
  
  flame_aura: {
    id: 'flame_aura',
    name: '火焰光环',
    type: 'effect',
    offsetX: 0,
    offsetY: -23,
    size: 26,
    color: 0xff6600,
    secondaryColor: 0xff3333,
    alpha: 0.6,
    animated: true,
    animationCycle: 120,
    animationRange: 0.8,
  },
};

// ========== 所有装饰配件汇总 ==========

export const DECORATION_CONFIGS: Record<string, DecorationConfig> = {
  ...HEAD_DECORATIONS,
  ...BACK_DECORATIONS,
  ...EFFECT_DECORATIONS,
};

// ========== 装饰皮肤列表 ==========

export const DECORATION_SKINS: DecorationSkin[] = [
  // ========== 普通档皮肤（解锁免费） ==========
  
  {
    id: 'basic',
    name: '基础皮肤',
    tier: 'normal',
    decorations: [],
    description: '无装饰的纯色火柴人',
    unlocked: true,
    price: 0,
  },
  
  {
    id: 'demon_normal',
    name: '恶魔套装',
    tier: 'normal',
    decorations: ['demon_horns'],
    description: '恶魔角头饰，红色尖角造型',
    unlocked: true,
    price: 100,
  },
  
  {
    id: 'angel_normal',
    name: '天使套装',
    tier: 'normal',
    decorations: ['angel_ring'],
    description: '天使光环头饰，金色圆环造型',
    unlocked: true,
    price: 100,
  },
  
  {
    id: 'baseball_normal',
    name: '棒球手套装',
    tier: 'normal',
    decorations: ['baseball_cap'],
    description: '棒球帽头饰，蓝色帽子造型',
    unlocked: true,
    price: 100,
  },
  
  {
    id: 'crown_normal',
    name: '皇冠套装',
    tier: 'normal',
    decorations: ['crown'],
    description: '皇冠头饰，金色皇冠造型',
    unlocked: true,
    price: 150,
  },
  
  {
    id: 'ninja_normal',
    name: '忍者套装',
    tier: 'normal',
    decorations: ['ninja_mask'],
    description: '忍者头巾头饰，黑色头巾造型',
    unlocked: true,
    price: 100,
  },
  
  {
    id: 'wizard_normal',
    name: '魔法师套装',
    tier: 'normal',
    decorations: ['wizard_hat'],
    description: '魔法师帽头饰，紫色尖帽造型',
    unlocked: true,
    price: 150,
  },
  
  {
    id: 'cape_normal',
    name: '披风套装',
    tier: 'normal',
    decorations: ['cape'],
    description: '红色披风背部装饰',
    unlocked: true,
    price: 120,
  },
  
  // ========== 特效档皮肤（需要购买解锁） ==========
  
  {
    id: 'demon_special',
    name: '恶魔特效套装',
    tier: 'special',
    decorations: ['demon_horns', 'demon_wings', 'flame_footprint'],
    description: '恶魔角 + 恶魔翅膀 + 火焰足迹特效',
    unlocked: false,
    price: 500,
  },
  
  {
    id: 'angel_special',
    name: '天使特效套装',
    tier: 'special',
    decorations: ['angel_ring', 'angel_wings', 'frost_footprint'],
    description: '天使光环 + 天使翅膀 + 冰霜足迹特效',
    unlocked: false,
    price: 500,
  },
  
  {
    id: 'lightning_special',
    name: '闪电特效套装',
    tier: 'special',
    decorations: ['lightning_aura'],
    description: '闪电光环特效，金色闪电环绕',
    unlocked: false,
    price: 800,
  },
  
  {
    id: 'flame_special',
    name: '火焰特效套装',
    tier: 'special',
    decorations: ['flame_aura', 'flame_footprint'],
    description: '火焰光环 + 火焰足迹特效',
    unlocked: false,
    price: 600,
  },
  
  {
    id: 'royal_special',
    name: '皇家特效套装',
    tier: 'special',
    decorations: ['crown', 'cape', 'lightning_aura'],
    description: '皇冠 + 披风 + 闪电光环特效',
    unlocked: false,
    price: 1000,
  },
];

// ========== 装饰配件层级配置 ==========

export const DECORATION_LAYER_CONFIG = {
  /** 背部装饰在最底层（层级0） */
  backDecorationLayer: 0,
  /** 腿部在层级1 */
  legLayer: 1,
  /** 躯干在中间（层级2） */
  bodyLayer: 2,
  /** 手臂在层级3 */
  armLayer: 3,
  /** 头部在层级4 */
  headLayer: 4,
  /** 头饰在最上层（层级5） */
  headDecorationLayer: 5,
  /** 特效在最上层（层级6） */
  effectDecorationLayer: 6,
} as const;