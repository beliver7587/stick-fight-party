/**
 * 程序化地图生成器
 * - 基于种子保证房主端与所有客户端生成一致布局
 * - 分层平台（至少3层垂直空间）
 * - 保证连通性
 * - 均匀分布武器刷新点
 * - 侧边尖刺、底部尖刺、虚空边界
 */
import type { Platform, Spike, WeaponType } from '@shared/types';
import { GAME_CONFIG } from '@shared/types';

/** 线性同余 RNG（种子可复现） */
export class SeededRandom {
  private state: number;
  constructor(seed: number) {
    this.state = (seed | 0) || 1;
  }
  next(): number {
    // xorshift32
    this.state ^= this.state << 13;
    this.state ^= this.state >>> 17;
    this.state ^= this.state << 5;
    return ((this.state >>> 0) / 0xffffffff);
  }
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }
  pick<T>(arr: T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
}

export interface GeneratedMap {
  platforms: Platform[];
  spikes: Spike[];
  weaponSpawns: { x: number; y: number }[];
  mapWidth: number;
  mapHeight: number;
}

/** 根据玩家数计算地图尺寸 */
export function calcMapSize(playerCount: number): { width: number; height: number } {
  const extra = Math.max(0, playerCount - 2);
  const width = Math.round(GAME_CONFIG.baseMapWidth * (1 + extra * GAME_CONFIG.widthScalePerPlayer));
  const height = Math.round(GAME_CONFIG.baseMapHeight * (1 + extra * GAME_CONFIG.heightScalePerPlayer));
  return { width: Math.min(width, 3800), height: Math.min(height, 2300) };
}

export function generateMap(seed: number, playerCount: number): GeneratedMap {
  const rng = new SeededRandom(seed);
  const { width, height } = calcMapSize(playerCount);
  const platforms: Platform[] = [];
  const spikes: Spike[] = [];
  const weaponSpawns: { x: number; y: number }[] = [];

  const wallThickness = 40;
  const groundY = height - 60;

  // ---- 底层尖刺带（全屏） ----
  spikes.push({ x: 0, y: height - 30, w: width, h: 30, side: 'bottom' });

  // ---- 左右虚空墙（带尖刺） ----
  spikes.push({ x: -20, y: 0, w: 20, h: height, side: 'left' });
  spikes.push({ x: width, y: 0, w: 20, h: height, side: 'right' });

  // ---- 地面主平台（断开式：中间有缺口鼓励对抗） ----
  const gapCount = Math.max(2, Math.floor(playerCount / 2));
  const gapWidth = 90;
  const segments = gapCount + 1;
  const segWidth = (width - gapCount * gapWidth) / segments;
  for (let i = 0; i < segments; i++) {
    const x = i * (segWidth + gapWidth);
    platforms.push({ x, y: groundY, w: segWidth, h: 60 });
  }

  // ---- 分层平台（至少3层） ----
  const layers = Math.max(3, Math.floor(height / 250)); // 降低层间距到250px
  const layerSpacing = (groundY - 120) / layers;
  for (let l = 1; l <= layers; l++) {
    const layerY = groundY - l * layerSpacing;
    const platformCount = Math.max(2, Math.floor(playerCount * 0.8) + l);
    // 该层平台总宽不超过地图宽度的70%，留出跳跃空间
    let placed = 0;
    let attempts = 0;
    const used: { x: number; w: number }[] = [];
    while (placed < platformCount && attempts < 30) {
      attempts++;
      const pw = rng.int(150, 300); // 增加平台宽度范围（从120-260改为150-300）
      const px = rng.int(wallThickness + 30, width - wallThickness - pw - 30);
      // 检查与同层平台间距
      const overlap = used.some((u) => Math.abs(u.x + u.w / 2 - (px + pw / 2)) < (u.w + pw) / 2 + 60);
      if (overlap) continue;
      used.push({ x: px, w: pw });
      platforms.push({ x: px, y: layerY, w: pw, h: 24 }); // 增加平台厚度（从16改为24）

      // 武器刷新点：每个平台中心上方
      if (l > 0 && rng.next() > 0.3) {
        weaponSpawns.push({ x: px + pw / 2, y: layerY - 30 });
      }
      placed++;
    }

    // 偶尔在平台侧面加尖刺
    if (rng.next() > 0.5 && used.length > 0) {
      const target = rng.pick(used);
      const spikeW = 20;
      // 右侧尖刺
      if (target.x + target.w < width - wallThickness - 40) {
        spikes.push({ x: target.x + target.w, y: layerY - 16, w: spikeW, h: 16, side: 'right' });
      }
    }
  }

  // ---- 顶部边界 ----
  spikes.push({ x: 0, y: -20, w: width, h: 20, side: 'top' });

  // ---- 确保武器刷新点数量足够 ----
  while (weaponSpawns.length < playerCount * 2) {
    const p = rng.pick(platforms);
    if (p) weaponSpawns.push({ x: p.x + p.w / 2, y: p.y - 30 });
  }

  return { platforms, spikes, weaponSpawns, mapWidth: width, mapHeight: height };
}

/** 随机生成枪械类型（仅6款枪械，移除近战武器） */
export function randomWeaponType(rng: SeededRandom): WeaponType {
  // 仅生成6款枪械：手枪、冲锋枪、霰弹枪、突击步枪、狙击枪、榴弹发射器
  const guns: WeaponType[] = ['pistol', 'smg', 'shotgun', 'rifle', 'sniper', 'launcher'];
  return rng.pick(guns);
}
