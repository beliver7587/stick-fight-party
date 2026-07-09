/**
 * PixiJS 渲染器
 * 负责将 GameState 渲染为画面：火柴人、平台、武器、弹丸、特效
 * 相机：自适应缩放展示完整地图
 * 
 * 【大规模改造】实现分段式角色肢体系统和装饰配件皮肤体系
 * 【枪械系统】重写武器渲染，替换为6款枪械（手枪、冲锋枪、霰弹枪、突击步枪、狙击枪、榴弹发射器）
 */
import { Application, Container, Graphics, Text, TextStyle } from 'pixi.js';
import type { GameState, PlayerState, Platform, Spike, WeaponType, VisualEvent, WeaponVisualConfig } from '@shared/types';
import { WEAPON_CONFIGS, WEAPON_VISUAL_CONFIGS, HIT_FEEDBACK_CONFIGS, PROJECTILE_VISUAL_CONFIGS } from '@shared/types';
import { HEALTH_CONFIG } from '@shared/health-config';
import { SKIN_SYSTEM_CONFIG, FREE_SKINS, PAID_SKINS, type SkinConfig } from '@shared/skin-config';
import { STICKMAN_CONFIG, ACTION_POSES, WEAPON_ATTACK_POSE_MAP, type ActionPoseConfig } from '@shared/stickman-config';
import { DECORATION_CONFIGS, DECORATION_SKINS, DECORATION_LAYER_CONFIG, type DecorationConfig, type DecorationSkin } from '@shared/decoration-config';
import { GUN_CONFIGS, type GunType, type GunConfig } from '@shared/gun-config';
import { WEAPON_ATTACK_CONFIGS, RELOAD_CONFIG, type WeaponAttackConfig } from '@shared/weapon-attack-config';

const PLAYER_W = 26;
const PLAYER_H = 46;

// ===== 武器类型映射（兼容旧系统） =====
/**
 * 将旧的WeaponType映射到新的GunType
 * 服务端仍使用旧的WeaponType，客户端渲染使用新的GunType
 *
 * 映射规则：
 * - 'fist' → 特殊处理（拳头）
 * - 'pistol' → 'pistol'（手枪）
 * - 'shotgun' → 'shotgun'（霰弹枪）
 * - 'grenade' → 'launcher'（榴弹发射器）
 * - 新增武器需在服务端也添加对应的WeaponType
 */
function mapWeaponToGun(weapon: WeaponType): GunType | null {
  switch (weapon) {
    case 'pistol':
      return 'pistol';
    case 'shotgun':
      return 'shotgun';
    case 'grenade':
      return 'launcher';
    // 新增武器（需在服务端types.ts添加对应WeaponType）
    case 'smg':
      return 'smg';
    case 'rifle':
      return 'rifle';
    case 'sniper':
      return 'sniper';
    case 'fist':
      return null; // 拳头特殊处理
    default:
      return 'pistol'; // 默认映射到手枪
  }
}

interface PlayerVisual {
  container: Container;
  // ===== 分段肢体系统 =====
  head: Graphics; // 头部（圆形）
  body: Graphics; // 躯干（矩形）
  armL: Graphics; // 左臂（线条）
  armR: Graphics; // 右臂（线条）
  legL: Graphics; // 左腿（线条）
  legR: Graphics; // 右腿（线条）
  weaponGfx: Graphics;
  nickname: Text;
  healthBar: Graphics;
  skinId: string;
  skinColor: number;
  hitFlash: number;
  // ===== 武器动画新增字段 =====
  attackStartTime: number;
  weaponSwingOffset: number;
  weaponPrevX: number;
  // ===== 装饰配件系统 =====
  headDecoration: Container; // 头饰容器
  backDecoration: Container; // 背部装饰容器
  effectDecoration: Container; // 特效容器
  decorationSkinId: string; // 装饰皮肤ID
  // ===== 皮肤特效新增字段 =====
  glowContainer?: Container;
  particleContainer?: Container;
  // ===== 射击系统新增字段 =====
  muzzleFlashGraphics: Graphics; // 枪口火焰特效
  reloadGraphics: Graphics; // 换弹动画特效
  lastFireTime: number; // 上次射击时间（用于枪火持续时间）
  muzzleFlashAlpha: number; // 枪火透明度（渐变）
}

export class GameRenderer {
  app: Application;
  world: Container;
  private players = new Map<string, PlayerVisual>();
  private platformsGfx = new Graphics();
  private spikesGfx = new Graphics();
  private weaponsGfx = new Graphics();
  private projectilesGfx = new Graphics();
  private debugGfx = new Graphics();
  private canvasWidth = 1280;
  private canvasHeight = 720;
  private cameraX = 0;
  private cameraY = 0;
  private cameraScale = 1;
  private shakeAmount = 0;
  private onReady?: () => void;

  // ===== 命中反馈系统：粒子特效池 =====
  private particles: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    color: number;
    life: number;
    maxLife: number;
    size: number;
  }> = [];

  // ===== 手雷爆炸冲击波特效 =====
  private shockwaves: Array<{
    x: number;
    y: number;
    radius: number;
    maxRadius: number;
    color: number;
    alpha: number;
    life: number;
  }> = [];

  constructor() {
    this.app = new Application();
    this.world = new Container();
  }

  async init(canvas: HTMLCanvasElement, onReady?: () => void) {
    this.onReady = onReady;
    
    // 检测 WebGL 支持，优先 WebGL 1，fallback 到 Canvas 2D
    let glContext = null;
    try {
      // 尝试 WebGL 1 - 需要 stencil buffer 用于遮罩渲染
      glContext = canvas.getContext('webgl', {
        alpha: false,
        antialias: true,
        stencil: true, // 添加 stencil buffer
        preserveDrawingBuffer: false,
      });
      if (!glContext) {
        // 尝试 experimental-webgl (某些旧浏览器)
        glContext = canvas.getContext('experimental-webgl', {
          alpha: false,
          antialias: true,
          stencil: true,
        });
      }
    } catch (e) {
      console.warn('[Renderer] WebGL context creation failed:', e);
    }
    
    // 如果 WebGL 失败，使用 Canvas 2D
    const useCanvas = !glContext;
    if (useCanvas) {
      console.warn('[Renderer] WebGL not supported, falling back to Canvas 2D');
    } else {
      console.log('[Renderer] WebGL context created successfully');
    }
    
    await this.app.init({
      canvas,
      width: this.canvasWidth,
      height: this.canvasHeight,
      background: '#0a0a0f',
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      preference: useCanvas ? 'canvas' : 'webgl', // 强制使用 WebGL 1 或 Canvas 2D
      powerPreference: 'high-performance',
    });
    
    console.log('[Renderer] Renderer initialized:', {
      renderer: this.app.renderer.type,
      resolution: this.app.renderer.resolution,
      width: this.canvasWidth,
      height: this.canvasHeight,
    });
    
    this.app.stage.addChild(this.world);
    
    // ===== 层级排序（zIndex从小到大）：平台最底层 → 角色 → 血条/昵称最顶层 =====
    this.world.sortableChildren = true; // 启用层级排序
    
    // 1. 平台层（zIndex=0，最底层）
    this.platformsGfx.zIndex = 0;
    this.world.addChild(this.platformsGfx);
    
    // 2. 尖刺层（zIndex=1）
    this.spikesGfx.zIndex = 1;
    this.world.addChild(this.spikesGfx);
    
    // 3. 武器层（地面武器，zIndex=2）
    this.weaponsGfx.zIndex = 2;
    this.world.addChild(this.weaponsGfx);
    
    // 4. 弹丸层（zIndex=3）
    this.projectilesGfx.zIndex = 3;
    this.world.addChild(this.projectilesGfx);
    this.world.addChild(this.debugGfx);

    window.addEventListener('resize', this.handleResize);
    this.handleResize();
    this.onReady?.();
  }

  private handleResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvasWidth = w;
    this.canvasHeight = h;
    this.app.renderer.resize(w, h);
  };

  setShake(amount: number) {
    this.shakeAmount = Math.max(this.shakeAmount, amount);
  }

  destroy() {
    window.removeEventListener('resize', this.handleResize);
    
    // PixiJS v8 destroy bug workaround - 使用 any 类型绕过类型检查
    const renderer = this.app.renderer as any;
    if (renderer && typeof renderer._cancelResize === 'function') {
      renderer._cancelResize();
    }
    
    // 安全销毁 Application
    try {
      this.app.destroy(true, { children: true, texture: true });
    } catch (e) {
      console.warn('[Renderer] Application destroy error:', e);
    }
  }

  /** 渲染一帧 */
  render(state: GameState, selfId?: string) {
    // ===== 日志输出：渲染状态 =====
    if (!this.lastRenderLog || Date.now() - this.lastRenderLog > 1000) {
      console.log(`[渲染] 状态 => 玩家数: ${state.players.length}, 平台数: ${state.platforms.length}, 武器数: ${state.weapons.length}`);
      this.lastRenderLog = Date.now();
    }

    // ===== 处理视觉反馈事件 =====
    this.processVisualEvents(state.visualEvents);

    // 相机：自适应展示完整地图
    this.updateCamera(state.mapWidth, state.mapHeight);

    // 静态层（仅首次或地图变化时重绘）
    if (this.platformsGfx.children.length === 0 || this.mapChanged(state)) {
      console.log(`[渲染] 绘制静态地图 => 平台: ${state.platforms.length}, 尖刺: ${state.spikes.length}`);
      this.drawStaticMap(state);
    }

    // 武器
    this.drawWeapons(state);

    // 弹丸
    this.drawProjectiles(state);

    // ===== 粒子特效渲染 =====
    this.updateParticles();

    // ===== 冲击波特效渲染 =====
    this.updateShockwaves();

    // 玩家
    this.syncPlayers(state);
    for (const p of state.players) {
      this.drawPlayer(p);
    }
    // 清理已移除玩家
    for (const [id, v] of this.players) {
      if (!state.players.find((p) => p.id === id)) {
        this.world.removeChild(v.container);
        v.container.destroy({ children: true });
        this.players.delete(id);
      }
    }

    // ===== 性能优化：限制粒子数量 =====
    this.limitParticles();

    // 屏幕震动衰减
    if (this.shakeAmount > 0) {
      this.shakeAmount *= 0.85;
      if (this.shakeAmount < 0.1) this.shakeAmount = 0;
    }
  }

  /** 处理视觉反馈事件 */
  private processVisualEvents(events: VisualEvent[]) {
    for (const event of events) {
      switch (event.type) {
        case 'hit':
          // 命中特效（粒子飞溅 + 震屏）
          this.triggerHitFeedback(event.x, event.y, event.weapon);
          break;
        case 'kill':
          // 击杀特效（角色碎裂消散）
          if (event.victimColor) {
            this.triggerKillEffect(event.x, event.y, event.victimColor);
          }
          break;
        case 'explosion':
          // 手雷爆炸特效（冲击波 + 高亮闪光）
          this.spawnShockwave(event.x, event.y);
          // 爆炸粒子
          this.spawnHitParticles(event.x, event.y, 'grenade', 15);
          break;
      }
    }
  }

  private lastRenderLog = 0;
  private lastPlayerLog = 0;

  private lastMapSig = '';
  private mapChanged(state: GameState): boolean {
    const sig = state.mapWidth + 'x' + state.mapHeight + ':' + state.platforms.length + ':' + state.spikes.length;
    if (sig === this.lastMapSig) return false;
    this.lastMapSig = sig;
    return true;
  }

  private updateCamera(mapW: number, mapH: number) {
    // 缩放：让地图完整显示
    const scaleX = this.canvasWidth / mapW;
    const scaleY = this.canvasHeight / mapH;
    this.cameraScale = Math.min(scaleX, scaleY) * 0.92;
    this.cameraX = mapW / 2;
    this.cameraY = mapH / 2;

    const shakeX = (Math.random() - 0.5) * this.shakeAmount * 2;
    const shakeY = (Math.random() - 0.5) * this.shakeAmount * 2;

    this.world.scale.set(this.cameraScale);
    this.world.x = this.canvasWidth / 2 - this.cameraX * this.cameraScale + shakeX;
    this.world.y = this.canvasHeight / 2 - this.cameraY * this.cameraScale + shakeY;
  }

  private drawStaticMap(state: GameState) {
    this.platformsGfx.clear();
    this.spikesGfx.clear();

    // 平台：暗红+深灰扁平风格（荒野遗迹主题）
    for (const p of state.platforms) {
      // 主体
      this.platformsGfx.rect(p.x, p.y, p.w, p.h).fill({ color: 0x2a2530 });
      // 顶部高亮
      this.platformsGfx.rect(p.x, p.y, p.w, 4).fill({ color: 0x8a4a3a });
      // 边框
      this.platformsGfx.rect(p.x, p.y, p.w, p.h).stroke({ color: 0x4a3540, width: 2 });
    }

    // 尖刺
    for (const s of state.spikes) {
      this.drawSpikes(this.spikesGfx, s);
    }
  }

  private drawSpikes(g: Graphics, s: Spike) {
    g.rect(s.x, s.y, s.w, s.h).fill({ color: 0x1a0a0a });
    const spikeColor = 0xff4444;
    const spikeStep = 16;
    if (s.side === 'bottom') {
      for (let x = s.x; x < s.x + s.w; x += spikeStep) {
        g.poly([x, s.y, x + spikeStep, s.y, x + spikeStep / 2, s.y + s.h]).fill({ color: spikeColor });
      }
    } else if (s.side === 'top') {
      for (let x = s.x; x < s.x + s.w; x += spikeStep) {
        g.poly([x, s.y + s.h, x + spikeStep, s.y + s.h, x + spikeStep / 2, s.y]).fill({ color: spikeColor });
      }
    } else if (s.side === 'left') {
      for (let y = s.y; y < s.y + s.h; y += spikeStep) {
        g.poly([s.x + s.w, y, s.x + s.w, y + spikeStep, s.x, y + spikeStep / 2]).fill({ color: spikeColor });
      }
    } else if (s.side === 'right') {
      for (let y = s.y; y < s.y + s.h; y += spikeStep) {
        g.poly([s.x, y, s.x, y + spikeStep, s.x + s.w, y + spikeStep / 2]).fill({ color: spikeColor });
      }
    }
  }

  private drawWeapons(state: GameState) {
    this.weaponsGfx.clear();
    const now = Date.now();

    for (const w of state.weapons) {
      const visualCfg = WEAPON_VISUAL_CONFIGS[w.weapon];
      const color = visualCfg.color;

      // ===== 浮动 + 发光呼吸效果 =====
      const floatY = Math.sin(now / 300 + w.x) * 4; // 垂直浮动
      const glowAlpha = 0.15 + Math.sin(now / 500 + w.x) * 0.1; // 发光呼吸
      const y = w.y + floatY;

      // 发光底层（渐变扩散）
      this.weaponsGfx.circle(w.x, y + 16, 24).fill({ color, alpha: glowAlpha * 0.5 });
      this.weaponsGfx.circle(w.x, y + 16, 16).fill({ color, alpha: glowAlpha });
      this.weaponsGfx.circle(w.x, y + 16, 12).fill({ color, alpha: glowAlpha * 1.5 });

      // 武器本体绘制（地面简化版）
      this.drawGroundWeapon(this.weaponsGfx, w.weapon, w.x, y, color);

      // 武器名称简标（极简几何）
      this.weaponsGfx.circle(w.x, y - 8, 3).fill({ color: 0xffffff, alpha: 0.6 });
    }
  }

  /** 绘制地面武器（枪械系统重写） */
  private drawGroundWeapon(g: Graphics, weapon: WeaponType, x: number, y: number, color: number) {
    // ===== 检查是否为拳头（特殊处理） =====
    if (weapon === 'fist') {
      // 拳头：圆形极简造型
      g.circle(x, y + 16, 6).fill({ color: 0xcccccc });
      return;
    }

    // ===== 映射到枪械类型 =====
    const gunType = mapWeaponToGun(weapon);
    if (!gunType) return;

    const gunCfg = GUN_CONFIGS[gunType];

    // PixiJS v8：直接在绘制坐标中加入偏移
    const offsetX = x;
    const offsetY = y + 16;

    // 地面武器：平放侧视角度，完整展示枪身全貌，尺寸略大（便于识别）
    const scale = 0.8; // 地面展示比例
    const len = gunCfg.length * scale;
    const height = gunCfg.height * scale;

    // 根据枪械类型绘制不同的外观
    switch (gunType) {
      case 'pistol': {
        // 手枪：小巧紧凑，短枪管+紧凑型握把+小型滑套
        // 枪身（深灰色）
        g.rect(offsetX - len / 2, offsetY - height / 2, len * 0.7, height).fill({ color: gunCfg.bodyColor });
        // 枪管（黑色，短）
        g.rect(offsetX - len / 2 + len * 0.7, offsetY - height / 3, len * 0.3, height * 0.6).fill({ color: gunCfg.accentColor });
        // 握把（黑色，紧凑型）
        g.rect(offsetX - len / 2 + len * 0.15, offsetY + height / 2, height * 0.4, height * 0.8).fill({ color: gunCfg.accentColor });
        // 滑套高亮
        g.rect(offsetX - len / 2, offsetY - height / 2, len * 0.5, 2).fill({ color: 0xffffff, alpha: 0.15 });
        break;
      }

      case 'smg': {
        // 冲锋枪：直弹匣在握把前方，枪身细长呈长条状
        // 枪身（黑色）
        g.rect(offsetX - len / 2, offsetY - height / 3, len, height * 0.5).fill({ color: gunCfg.bodyColor });
        // 直弹匣（深灰色，握把前方）
        g.rect(offsetX - len / 2 + len * 0.4, offsetY, height * 0.3, height * 1.2).fill({ color: gunCfg.accentColor });
        // 握把（黑色）
        g.rect(offsetX - len / 2 + len * 0.2, offsetY + height / 3, height * 0.4, height * 0.8).fill({ color: gunCfg.bodyColor });
        // 枪管细长
        g.rect(offsetX + len / 2 - height * 0.3, offsetY - height / 4, height * 0.3, height * 0.3).fill({ color: gunCfg.bodyColor });
        break;
      }

      case 'shotgun': {
        // 霰弹枪：粗枪管+泵动护木+管状弹仓，枪身粗壮厚重
        // 枪管（黑色，最粗）
        g.rect(offsetX - len / 2, offsetY - height / 2, len * 0.7, height).fill({ color: gunCfg.accentColor });
        // 泵动护木（金属灰）
        g.rect(offsetX - len / 2 + len * 0.35, offsetY - height / 3, len * 0.2, height * 0.6).fill({ color: 0x707070 });
        // 枪托（深棕色）
        g.rect(offsetX + len / 2 - len * 0.3, offsetY - height / 4, len * 0.3, height * 0.5).fill({ color: gunCfg.bodyColor });
        // 管状弹仓
        g.rect(offsetX - len / 2, offsetY + height / 4, len * 0.5, height * 0.2).fill({ color: gunCfg.accentColor, alpha: 0.7 });
        break;
      }

      case 'rifle': {
        // 突击步枪：弧形弹匣在握把前方，带前护木
        // 枪身（军绿色）
        g.rect(offsetX - len / 2, offsetY - height / 3, len, height * 0.5).fill({ color: gunCfg.bodyColor });
        // 弧形弹匣（黑色，握把前方）
        g.moveTo(offsetX - len / 2 + len * 0.4, offsetY)
          .lineTo(offsetX - len / 2 + len * 0.4 + height * 0.3, offsetY + height * 0.2)
          .lineTo(offsetX - len / 2 + len * 0.4 + height * 0.3, offsetY + height * 1.5)
          .lineTo(offsetX - len / 2 + len * 0.4, offsetY + height * 1.2)
          .fill({ color: gunCfg.accentColor });
        // 前护木（军绿色）
        g.rect(offsetX - len / 2 + len * 0.1, offsetY - height / 4, len * 0.3, height * 0.4).fill({ color: gunCfg.bodyColor });
        // 握把（黑色）
        g.rect(offsetX - len / 2 + len * 0.35, offsetY + height / 3, height * 0.4, height * 0.6).fill({ color: gunCfg.accentColor });
        break;
      }

      case 'sniper': {
        // 狙击枪：超长枪管+枪身修长+瞄准镜，整体最长的武器
        // 枪身（黑色，纤细）
        g.rect(offsetX - len / 2, offsetY - height / 3, len, height * 0.4).fill({ color: gunCfg.bodyColor });
        // 瞄准镜（银色，突出）
        g.rect(offsetX - len / 2 + len * 0.15, offsetY - height * 0.8, len * 0.25, height * 0.35).fill({ color: gunCfg.scopeColor ?? 0xC0C0C0 });
        // 瞄准镜镜头（高亮）
        g.circle(offsetX - len / 2 + len * 0.15 + len * 0.125, offsetY - height * 0.65, height * 0.15).fill({ color: 0xffffff, alpha: 0.3 });
        // 枪托（深色）
        g.rect(offsetX + len / 2 - len * 0.15, offsetY - height / 4, len * 0.15, height * 0.5).fill({ color: gunCfg.accentColor });
        // 握把
        g.rect(offsetX - len / 2 + len * 0.35, offsetY + height / 3, height * 0.35, height * 0.5).fill({ color: gunCfg.bodyColor });
        break;
      }

      case 'launcher': {
        // 榴弹发射器：短粗枪管+大口径+转轮式弹仓，枪口口径明显大于其他枪
        // 枪身（深灰色，短粗）
        g.rect(offsetX - len / 2, offsetY - height / 2, len * 0.6, height).fill({ color: gunCfg.bodyColor });
        // 大口径枪口（夸张的大口径）
        g.circle(offsetX + len / 2 - height * 0.2, offsetY, height * 0.5).fill({ color: gunCfg.bodyColor });
        g.circle(offsetX + len / 2 - height * 0.2, offsetY, height * 0.3).fill({ color: 0x1A1A1A });
        // 转轮式弹仓（橙色标识）
        g.rect(offsetX - len / 2 + len * 0.1, offsetY + height / 4, len * 0.3, height * 0.4).fill({ color: gunCfg.accentColor });
        // 握把
        g.rect(offsetX - len / 2 + len * 0.15, offsetY + height / 2, height * 0.5, height * 0.7).fill({ color: gunCfg.bodyColor });
        break;
      }
    }
  }

  private weaponColor(w: WeaponType): number {
    // ===== 检查是否为拳头（特殊处理） =====
    if (w === 'fist') return 0xcccccc;

    // ===== 映射到枪械类型，使用gun-config中的颜色 =====
    const gunType = mapWeaponToGun(w);
    if (!gunType) return 0xcccccc;

    const gunCfg = GUN_CONFIGS[gunType];
    return gunCfg.glowColor; // 使用枪械的发光颜色
  }

  private drawProjectiles(state: GameState) {
    this.projectilesGfx.clear();
    const now = Date.now();

    for (const pr of state.projectiles) {
      // ===== 检查是否为拳头/近战武器（无弹道） =====
      if (pr.weapon === 'fist' || pr.weapon === 'sword' || pr.weapon === 'hammer') {
        continue; // 近战武器无弹丸，跳过绘制
      }

      // ===== 映射到枪械类型 =====
      const gunType = mapWeaponToGun(pr.weapon);
      if (!gunType) continue;

      const gunCfg = GUN_CONFIGS[gunType];

      if (gunType === 'launcher') {
        // ===== 榴弹发射器：抛物线飞行 + 旋转 + 爆炸预警 =====
        const rotation = now / 100; // 持续旋转
        const blinkAlpha = Math.sin(now / 150) * 0.4 + 0.5; // 快速闪烁预警

        // 榴弹本体（旋转椭圆）
        const size = gunCfg.bulletTrailWidth; // 榴弹较大
        this.projectilesGfx.circle(pr.x, pr.y, size).fill({ color: gunCfg.accentColor });
        this.projectilesGfx.circle(pr.x, pr.y, size).stroke({ color: 0x1a5a30, width: 2 });
        // 引信（旋转）
        const fuseX = pr.x + Math.cos(rotation) * 2;
        const fuseY = pr.y - size - 3 + Math.sin(rotation) * 1;
        this.projectilesGfx.circle(fuseX, fuseY, 2).fill({ color: 0xFF6B00 });
        // 爆炸预警光环
        this.projectilesGfx.circle(pr.x, pr.y, size + 5).fill({ color: 0xff6600, alpha: blinkAlpha * 0.3 });

      } else {
        // ===== 其他枪械：高速直线子弹 + 拖尾特效 =====
        const speed = Math.hypot(pr.vx, pr.vy);
        const angle = Math.atan2(pr.vy, pr.vx);

        // 计算拖尾终点（向后延伸）
        const trailLength = gunCfg.bulletTrailLength;
        const trailEndX = pr.x - Math.cos(angle) * trailLength;
        const trailEndY = pr.y - Math.sin(angle) * trailLength;

        // 子弹拖尾（渐变）
        this.projectilesGfx.moveTo(trailEndX, trailEndY)
          .lineTo(pr.x, pr.y)
          .stroke({
            color: gunCfg.accentColor,
            width: gunCfg.bulletTrailWidth,
            alpha: 0.7
          });

        // 子弹本体（高亮点）
        this.projectilesGfx.circle(pr.x, pr.y, gunCfg.bulletTrailWidth + 1)
          .fill({ color: 0xffffff, alpha: 0.8 });

        // 特殊效果：霰弹枪多弹丸（已在服务端生成多个projectile，此处无需特殊处理）
        // 特殊效果：狙击枪粗长拖尾（已在gun-config中配置）
      }
    }
  }

  private syncPlayers(state: GameState) {
    for (const ps of state.players) {
      let v = this.players.get(ps.id);
      if (!v) {
        v = this.createPlayerVisual(ps);
        this.players.set(ps.id, v);
        this.world.addChild(v.container);
      }
    }
  }

  private createPlayerVisual(ps: PlayerState): PlayerVisual {
    const container = new Container();
    container.zIndex = 5; // 角色层（高于平台zIndex=0）
    container.sortableChildren = true; // 启用容器内部层级排序

    // ===== 获取皮肤配置 =====
    const skinConfig = this.getSkinConfig(ps.skinId ?? SKIN_SYSTEM_CONFIG.defaultSkinId);
    const skinColor = skinConfig.colors.primary ?? this.parseColor(ps.color);

    // ===== 创建分段肢体 Graphics =====
    const head = new Graphics();
    const body = new Graphics();
    const armL = new Graphics();
    const armR = new Graphics();
    const legL = new Graphics();
    const legR = new Graphics();
    const weaponGfx = new Graphics();
    const healthBar = new Graphics();

    // ===== 创建射击系统特效 Graphics =====
    const muzzleFlashGraphics = new Graphics();
    const reloadGraphics = new Graphics();

    // ===== 创建装饰配件容器（层级固定） =====
    const backDecoration = new Container(); // 背部装饰在最底层
    const headDecoration = new Container(); // 头饰在最上层
    headDecoration.y = -46; // 头饰容器位置：头顶位置（Y = -46）
    const effectDecoration = new Container(); // 特效在最上层

    // ===== 按层级顺序添加到容器 =====
    container.addChild(backDecoration); // 层级0：背部装饰
    container.addChild(legL); // 层级1：左腿
    container.addChild(legR); // 层级1：右腿
    container.addChild(body); // 层级2：躯干
    container.addChild(armL); // 层级3：左臂
    container.addChild(armR); // 层级3：右臂
    container.addChild(head); // 层级4：头部
    container.addChild(weaponGfx); // 层级4：武器
    container.addChild(muzzleFlashGraphics); // 层级5：枪口火焰
    container.addChild(headDecoration); // 层级6：头饰
    container.addChild(effectDecoration); // 层级7：特效
    container.addChild(reloadGraphics); // 层级8：换弹动画
    container.addChild(healthBar); // 血条

    // ===== 昵称 =====
    const nickname = new Text({
      text: ps.nickname,
      style: new TextStyle({
        fill: '#ffffff',
        fontSize: 14,
        fontFamily: 'Noto Sans SC, sans-serif',
        stroke: { color: '#000000', width: 3 },
      }),
    });
   nickname.anchor.set(0.5, 1);
    nickname.y = -66; // 名字位置：头顶上方20px（-46 - 20 = -66）
    container.addChild(nickname);

    // ===== 皮肤特效容器（付费皮肤） =====
    let glowContainer: Container | undefined;
    let particleContainer: Container | undefined;

    if (skinConfig.tier !== 'free' && skinConfig.effects.type !== 'none') {
      // 霓虹发光特效
      if (skinConfig.effects.type === 'neon_glow') {
        glowContainer = new Container();
        const glow = new Graphics();
        glow.circle(0, -PLAYER_H / 2, 30).fill({ color: skinConfig.colors.glow ?? skinColor, alpha: 0.3 });
        glowContainer.addChild(glow);
        container.addChildAt(glowContainer, 0); // 放在最底层
      }

      // 粒子拖尾特效（需要动态更新）
      if (skinConfig.effects.type === 'particle_trail' || skinConfig.effects.type === 'flame') {
        particleContainer = new Container();
        container.addChildAt(particleContainer, 0);
      }
    }

    // ===== 初始化装饰配件（默认基础皮肤） =====
    this.initDecorations(ps, headDecoration, backDecoration, effectDecoration, skinColor);

    return {
      container,
      head,
      body,
      armL,
      armR,
      legL,
      legR,
      weaponGfx,
      nickname,
      healthBar,
      skinId: ps.skinId ?? SKIN_SYSTEM_CONFIG.defaultSkinId,
      skinColor,
      hitFlash: 0,
      attackStartTime: 0,
      weaponSwingOffset: 0,
      weaponPrevX: 0,
      headDecoration,
      backDecoration,
      effectDecoration,
      decorationSkinId: 'basic', // 默认基础皮肤
      glowContainer,
      particleContainer,
      muzzleFlashGraphics,
      reloadGraphics,
      lastFireTime: 0,
      muzzleFlashAlpha: 0,
    };
  }

  /** 初始化装饰配件 */
  private initDecorations(
    ps: PlayerState,
    headDecoration: Container,
    backDecoration: Container,
    effectDecoration: Container,
    skinColor: number
  ) {
    // 根据装饰皮肤ID获取配置
    const decoSkin = this.getDecorationSkin('basic'); // 默认基础皮肤
    if (!decoSkin) return;

    // 清空容器
    headDecoration.removeChildren();
    backDecoration.removeChildren();
    effectDecoration.removeChildren();

    // 绘制装饰配件
    for (const decoId of decoSkin.decorations) {
      const decoConfig = DECORATION_CONFIGS[decoId];
      if (!decoConfig) continue;

      const decoGfx = new Graphics();
      this.drawDecorationShape(decoGfx, decoConfig, skinColor, Date.now());

      // 根据类型添加到对应容器
      if (decoConfig.type === 'head') {
        headDecoration.addChild(decoGfx);
      } else if (decoConfig.type === 'back') {
        backDecoration.addChild(decoGfx);
      } else if (decoConfig.type === 'effect') {
        effectDecoration.addChild(decoGfx);
      }
    }
  }

  private drawPlayer(ps: PlayerState) {
    // ===== 日志输出：玩家绘制 =====
    if (!this.lastPlayerLog || Date.now() - this.lastPlayerLog > 2000) {
      console.log(`[渲染] 绘制玩家 => ID: ${ps.id}, 位置: (${ps.x.toFixed(1)}, ${ps.y.toFixed(1)}), 状态: ${ps.state}, 存活: ${ps.alive}`);
      this.lastPlayerLog = Date.now();
    }

    const v = this.players.get(ps.id);
    if (!v) return;

    const now = Date.now();

    // ===== 武器自然摆动（惯性效果） =====
    const dx = ps.x - v.weaponPrevX;
    v.weaponPrevX = ps.x;
    v.weaponSwingOffset += dx * 0.3;
    v.weaponSwingOffset *= 0.85;

    // ===== 位置更新 =====
    v.container.x = ps.x;
    v.container.y = ps.y + PLAYER_H;

    // ===== 武器跟随转身翻转 =====
    v.container.scale.x = ps.facing;

    // ===== 无敌闪烁 =====
    if (ps.invincibleUntil > now) {
      v.container.alpha = Math.sin(now / 60) > 0 ? 0.5 : 1;
    } else if (!ps.alive) {
      v.container.alpha = 0.3;
    } else {
      v.container.alpha = 1;
    }

    // ===== 受击闪白 =====
    const flashing = ps.state === 'hit';
    const skinConfig = this.getSkinConfig(ps.skinId ?? SKIN_SYSTEM_CONFIG.defaultSkinId);
    const skinColor = skinConfig.colors.primary ?? this.parseColor(ps.color);
    const bodyColor = flashing ? 0xffffff : skinColor;

    // ===== 绘制分段肢体（新增核心方法） =====
    this.drawStickmanBody(ps, v, bodyColor, now);

    // ===== 绘制装饰配件（新增核心方法） =====
    this.updateDecorations(ps, v, bodyColor, now);

    // ===== 血条绘制 =====
    this.drawHealthBar(ps, v);

    // ===== 皮肤特效更新 =====
    this.updateSkinEffects(ps, v, now);

    // ===== 新增：射击系统视觉表现 =====
    this.drawFireSystemEffects(ps, v, now);

    // ===== 死亡：碎裂效果用淡出 =====
    if (!ps.alive) {
      v.container.rotation = Math.PI / 2;
    } else {
      v.container.rotation = 0;
    }
  }

  /** 绘制射击系统视觉表现（枪口火焰 + 换弹动画） */
  private drawFireSystemEffects(ps: PlayerState, v: PlayerVisual, now: number) {
    v.muzzleFlashGraphics.clear();
    v.reloadGraphics.clear();

    // ===== 检查是否为枪械武器 =====
    if (ps.weapon === 'fist' || ps.weapon === 'sword' || ps.weapon === 'hammer') {
      return; // 近战武器无枪火和换弹动画
    }

    const attackConfig = WEAPON_ATTACK_CONFIGS[ps.weapon];
    if (!attackConfig) return;

    // ===== 枪口火焰特效 =====
    this.drawMuzzleFlash(ps, v, now, attackConfig);

    // ===== 换弹动画特效 =====
    if (ps.isReloading) {
      this.drawReloadAnimation(ps, v, now, attackConfig);
    }

    // ===== 空仓提示视觉反馈 =====
    if (ps.isEmptyMag && !ps.isReloading) {
      this.drawEmptyMagIndicator(ps, v);
    }
  }

  /** 绘制枪口火焰特效 */
  private drawMuzzleFlash(ps: PlayerState, v: PlayerVisual, now: number, attackConfig: WeaponAttackConfig) {
    // 检查上次射击时间，决定是否显示枪火
    const lastFireTime = ps.lastFireTime || v.lastFireTime;
    const muzzleFlashTime = 150; // 枪火持续时间150ms

    if (now - lastFireTime > muzzleFlashTime) {
      return; // 枪火已消失
    }

    // 计算枪火透明度（渐变淡出）
    const elapsed = now - lastFireTime;
    const alpha = 1 - (elapsed / muzzleFlashTime);

    // 获取枪械配置
    const gunType = mapWeaponToGun(ps.weapon);
    if (!gunType) return;

    const gunCfg = GUN_CONFIGS[gunType];
    const muzzleSize = gunCfg.muzzleFlashSize;

    // 枪口位置（跟随武器）
    const muzzleX = ps.facing * (PLAYER_W / 2 + 8);
    const muzzleY = 12;

    // ===== 根据武器类型绘制不同的枪火 =====
    switch (gunType) {
      case 'pistol': {
        // 手枪：小枪火
        v.muzzleFlashGraphics.circle(muzzleX, muzzleY, muzzleSize * 0.6).fill({ color: 0xffaa00, alpha: alpha });
        v.muzzleFlashGraphics.circle(muzzleX, muzzleY, muzzleSize * 0.3).fill({ color: 0xffffff, alpha: alpha * 0.8 });
        break;
      }

      case 'smg': {
        // 冲锋枪：连续快速闪烁（多帧叠加）
        for (let i = 0; i < 3; i++) {
          const offsetAlpha = alpha * (1 - i * 0.3);
          v.muzzleFlashGraphics.circle(muzzleX + i * 2 * ps.facing, muzzleY, muzzleSize * 0.4).fill({ color: 0xffaa00, alpha: offsetAlpha });
        }
        v.muzzleFlashGraphics.circle(muzzleX, muzzleY, muzzleSize * 0.2).fill({ color: 0xffffff, alpha: alpha });
        break;
      }

      case 'shotgun': {
        // 霰弹枪：大枪火且宽（扇形）
        v.muzzleFlashGraphics.moveTo(muzzleX, muzzleY - muzzleSize).lineTo(muzzleX + muzzleSize * ps.facing, muzzleY).lineTo(muzzleX, muzzleY + muzzleSize).closePath().fill({ color: 0xff6600, alpha: alpha });
        v.muzzleFlashGraphics.circle(muzzleX + muzzleSize * ps.facing * 0.5, muzzleY, muzzleSize * 0.5).fill({ color: 0xffffff, alpha: alpha * 0.7 });
        break;
      }

      case 'rifle': {
        // 突击步枪：中等枪火
        v.muzzleFlashGraphics.circle(muzzleX, muzzleY, muzzleSize * 0.5).fill({ color: 0xffaa00, alpha: alpha });
        v.muzzleFlashGraphics.circle(muzzleX, muzzleY, muzzleSize * 0.25).fill({ color: 0xffffff, alpha: alpha * 0.9 });
        break;
      }

      case 'sniper': {
        // 狙击枪：强闪光（高亮）
        v.muzzleFlashGraphics.circle(muzzleX, muzzleY, muzzleSize * 0.8).fill({ color: 0xffffff, alpha: alpha });
        v.muzzleFlashGraphics.circle(muzzleX, muzzleY, muzzleSize * 1.2).fill({ color: 0xffcc00, alpha: alpha * 0.5 });
        break;
      }

      case 'launcher': {
        // 榴弹发射器：发射火焰（旋转）
        const rotation = now / 50;
        v.muzzleFlashGraphics.circle(muzzleX, muzzleY, muzzleSize * 0.7).fill({ color: 0xff6600, alpha: alpha });
        v.muzzleFlashGraphics.moveTo(muzzleX, muzzleY).lineTo(muzzleX + Math.cos(rotation) * muzzleSize, muzzleY + Math.sin(rotation) * muzzleSize).stroke({ color: 0xffffff, width: 2, alpha: alpha * 0.6 });
        break;
      }
    }

    // 更新视觉状态的lastFireTime
    v.lastFireTime = lastFireTime;
    v.muzzleFlashAlpha = alpha;
  }

  /** 绘制换弹动画特效 */
  private drawReloadAnimation(ps: PlayerState, v: PlayerVisual, now: number, attackConfig: WeaponAttackConfig) {
    const reloadStartTime = ps.reloadStartTime || 0;
    const reloadTime = ps.isEmptyMag ? (attackConfig.emptyReloadTime || attackConfig.reloadTime) : attackConfig.reloadTime;

    // 计算换弹进度（0-1）
    const elapsed = now - reloadStartTime;
    const progress = Math.min(1, elapsed / reloadTime);

    // ===== 换弹进度条（头顶显示） =====
    const barWidth = 30;
    const barHeight = 4;
    const barX = -barWidth / 2;
    const barY = -55; // 头顶上方

    // 背景
    v.reloadGraphics.rect(barX, barY, barWidth, barHeight).fill({ color: 0x1a1a1a, alpha: 0.7 });

    // 进度条
    const filledWidth = barWidth * progress;
    const progressColor = progress < 0.3 ? 0xff4400 : progress < 0.7 ? 0xffaa00 : 0x00ff88;
    v.reloadGraphics.rect(barX, barY, filledWidth, barHeight).fill({ color: progressColor });

    // 边框
    v.reloadGraphics.rect(barX, barY, barWidth, barHeight).stroke({ color: 0x333333, width: 1 });

    // ===== 换弹文字提示 =====
    if (progress > 0.1 && progress < 0.9) {
      const reloadText = progress < 0.3 ? '换弹中...' : progress < 0.7 ? '换弹中...' : '即将完成';
      // 使用Graphics绘制文字（简化版，避免Text对象频繁创建）
      // 实际项目中建议使用Text对象
      v.reloadGraphics.circle(barX + filledWidth - 2, barY + barHeight / 2, 2).fill({ color: progressColor });
    }
  }

  /** 绘制空仓提示 */
  private drawEmptyMagIndicator(ps: PlayerState, v: PlayerVisual) {
    // 空仓提示：红色警示标记
    const indicatorX = ps.facing * (PLAYER_W / 2 + 4);
    const indicatorY = 12;

    // 红色警示圆圈
    v.muzzleFlashGraphics.circle(indicatorX, indicatorY, 6).stroke({ color: 0xff0000, width: 2, alpha: 0.8 });

    // X标记
    v.muzzleFlashGraphics.moveTo(indicatorX - 4, indicatorY - 4).lineTo(indicatorX + 4, indicatorY + 4).stroke({ color: 0xff0000, width: 2 });
    v.muzzleFlashGraphics.moveTo(indicatorX + 4, indicatorY - 4).lineTo(indicatorX - 4, indicatorY + 4).stroke({ color: 0xff0000, width: 2 });
  }

  /** 绘制分段肢体（核心方法） */
  private drawStickmanBody(ps: PlayerState, v: PlayerVisual, bodyColor: number, now: number) {
    // ===== 获取动作姿态 =====
    const pose = this.getCurrentPose(ps, now);

    // ===== 清空所有肢体 Graphics =====
    v.head.clear();
    v.body.clear();
    v.armL.clear();
    v.armR.clear();
    v.legL.clear();
    v.legR.clear();
    v.weaponGfx.clear();

    // ===== 计算动画参数 =====
    const t = now / 100;

    // ===== 头部：圆形，跟随姿态 =====
    const headAngle = this.calculateHeadAngle(pose, t);
    v.head.circle(0, STICKMAN_CONFIG.head.offsetY, STICKMAN_CONFIG.head.radius).fill({ color: bodyColor });

    // ===== 躯干：直线而非矩形（细线风格） =====
    const bodyScaleY = this.calculateBodyScaleY(pose, t);
    const bodyTopY = STICKMAN_CONFIG.body.offsetY;
    const bodyBottomY = bodyTopY + STICKMAN_CONFIG.body.length * bodyScaleY;
    
    // 从矩形改为直线绘制（stroke而非fill）
    v.body.moveTo(0, bodyTopY).lineTo(0, bodyBottomY).stroke({ 
      color: bodyColor, 
      width: STICKMAN_CONFIG.body.width // 2.5px细线
    });

    // ===== 左臂：线条（辅助手臂） =====
    const armLAngle = this.calculateArmLAngle(ps, pose, t);
    const armLJointY = STICKMAN_CONFIG.armL.jointY;
    const armLLength = STICKMAN_CONFIG.armL.length;
    const armLEndX = Math.sin(armLAngle) * armLLength * -1; // 向左偏移
    const armLEndY = armLJointY + Math.cos(armLAngle) * armLLength;
    
    v.armL.moveTo(0, armLJointY).lineTo(armLEndX, armLEndY).stroke({ 
      color: bodyColor, 
      width: STICKMAN_CONFIG.armL.width 
    });

    // ===== 右臂：线条（武器手臂） =====
    const armRAngle = this.calculateArmRAngle(ps, pose, t, now);
    const armRJointY = STICKMAN_CONFIG.armR.jointY;
    const armRLength = STICKMAN_CONFIG.armR.length;
    const armREndX = Math.sin(armRAngle) * armRLength; // 向右偏移
    const armREndY = armRJointY + Math.cos(armRAngle) * armRLength;
    
    v.armR.moveTo(0, armRJointY).lineTo(armREndX, armREndY).stroke({ 
      color: bodyColor, 
      width: STICKMAN_CONFIG.armR.width 
    });

    // ===== 武器跟随右臂末端 =====
    this.drawWeaponIcon(v.weaponGfx, ps.weapon, armREndX + v.weaponSwingOffset * 0.5, armREndY, armRAngle);

    // ===== 左腿：线条 =====
    const legLAngle = this.calculateLegLAngle(pose, t);
    const legLJointY = STICKMAN_CONFIG.legL.jointY;
    const legLLength = STICKMAN_CONFIG.legL.length;
    const legLEndX = Math.sin(legLAngle) * legLLength * -1; // 向左偏移
    const legLEndY = legLJointY + Math.cos(legLAngle) * legLLength;
    
    v.legL.moveTo(0, legLJointY).lineTo(legLEndX, legLEndY).stroke({ 
      color: bodyColor, 
      width: STICKMAN_CONFIG.legL.width 
    });

    // ===== 右腿：线条 =====
    const legRAngle = this.calculateLegRAngle(pose, t);
    const legRJointY = STICKMAN_CONFIG.legR.jointY;
    const legRLength = STICKMAN_CONFIG.legR.length;
    const legREndX = Math.sin(legRAngle) * legRLength; // 向右偏移
    const legREndY = legRJointY + Math.cos(legRAngle) * legRLength;
    
    v.legR.moveTo(0, legRJointY).lineTo(legREndX, legREndY).stroke({ 
      color: bodyColor, 
      width: STICKMAN_CONFIG.legR.width 
    });
  }

  /** 获取当前动作姿态 */
  private getCurrentPose(ps: PlayerState, now: number): ActionPoseConfig {
    // 使用 animState 字段（扩展版）
    const animState = ps.animState ?? ps.state;

    // 攻击姿态特殊处理
    if (animState === 'attack_windup' || animState === 'attack_hit' || animState === 'attack_recovery') {
      const poseMap = WEAPON_ATTACK_POSE_MAP[ps.weapon];
      if (poseMap) {
        if (animState === 'attack_windup') return ACTION_POSES[poseMap.windup];
        if (animState === 'attack_hit') return ACTION_POSES[poseMap.hit];
        if (animState === 'attack_recovery') return ACTION_POSES[poseMap.recovery];
      }
    }

    // 其他姿态直接映射
    const poseKey = animState;
    return ACTION_POSES[poseKey] ?? ACTION_POSES.idle;
  }

  /** 计算头部角度（呼吸晃动） */
  private calculateHeadAngle(pose: ActionPoseConfig, t: number): number {
    const baseAngle = pose.headAngle ?? 0;
    const range = pose.angleRange ?? 0;

    // 呼吸晃动
    if (pose.cycle) {
      return baseAngle + Math.sin(t / pose.cycle * Math.PI * 2) * range;
    }

    return baseAngle;
  }

  /** 计算躯干缩放Y（呼吸起伏） */
  private calculateBodyScaleY(pose: ActionPoseConfig, t: number): number {
    const baseScaleY = pose.bodyScaleY ?? 1.0;

    // 呼吸起伏（idle状态）
    if (pose.cycle && pose.name === '待机') {
      return baseScaleY + Math.sin(t / pose.cycle * Math.PI * 2) * 0.02; // 0.98-1.02范围
    }

    return baseScaleY;
  }

  /** 计算左臂角度（辅助手臂） */
  private calculateArmLAngle(ps: PlayerState, pose: ActionPoseConfig, t: number): number {
    const baseAngle = pose.armLAngle ?? 0;
    const range = pose.angleRange ?? Math.PI * 0.056; // ±5°

    // 呼吸晃动（idle状态）
    if (pose.cycle && pose.name === '待机') {
      return baseAngle + Math.sin(t / pose.cycle * Math.PI * 2) * range;
    }

    // 奔跑反向摆动
    if (pose.name === '奔跑') {
      const speedFactor = Math.abs(ps.vx) / 4.5; // 速度比例
      return baseAngle + Math.sin(t * speedFactor) * Math.PI * 0.28; // ±25°（反向）
    }

    return baseAngle;
  }

  /** 计算右臂角度（武器手臂） */
  private calculateArmRAngle(ps: PlayerState, pose: ActionPoseConfig, t: number, now: number): number {
    const baseAngle = pose.armRAngle ?? 0;

    // 攻击动画特殊处理
    if (ps.state === 'attack' && ps.ammoCooldown > 0) {
      const visualCfg = WEAPON_VISUAL_CONFIGS[ps.weapon];
      const animTimestamp = ps.animTimestamp ?? now; // 处理undefined
      const attackElapsed = now - animTimestamp;
      const totalAttackTime = visualCfg.windupTime + visualCfg.hitTime + visualCfg.recoveryTime;

      // 攻击进度（0-1）
      const progress = Math.min(1, attackElapsed / totalAttackTime);

      // 使用原攻击动画计算方法（保持兼容）
      return this.calculateAttackAnimation(ps.weapon, progress, visualCfg);
    }

    // 呼吸晃动（idle状态）
    if (pose.cycle && pose.name === '待机') {
      const range = pose.angleRange ?? Math.PI * 0.056;
      return baseAngle + Math.sin(t / pose.cycle * Math.PI * 2) * range;
    }

    // 奔跑反向摆动
    if (pose.name === '奔跑') {
      const speedFactor = Math.abs(ps.vx) / 4.5;
      return baseAngle + Math.sin(t * speedFactor) * Math.PI * 0.28;
    }

    return baseAngle;
  }

  /** 计算左腿角度 */
  private calculateLegLAngle(pose: ActionPoseConfig, t: number): number {
    const baseAngle = pose.legLAngle ?? 0;

    // 呼吸晃动（idle状态）
    if (pose.cycle && pose.name === '待机') {
      const range = Math.PI * 0.089; // ±8°
      return baseAngle + Math.sin(t / pose.cycle * Math.PI * 2) * range;
    }

    // 奔跑前后摆动
    if (pose.name === '奔跑') {
      const range = pose.angleRange ?? Math.PI * 0.33; // ±30°
      return baseAngle + Math.sin(t) * range;
    }

    return baseAngle;
  }

  /** 计算右腿角度 */
  private calculateLegRAngle(pose: ActionPoseConfig, t: number): number {
    const baseAngle = pose.legRAngle ?? 0;

    // 呼吸晃动（idle状态）
    if (pose.cycle && pose.name === '待机') {
      const range = Math.PI * 0.089;
      return baseAngle + Math.sin(t / pose.cycle * Math.PI * 2 + Math.PI) * range; // 反相位
    }

    // 奔跑前后摆动
    if (pose.name === '奔跑') {
      const range = pose.angleRange ?? Math.PI * 0.33;
      return baseAngle + Math.sin(t + Math.PI) * range; // 反相位
    }

    return baseAngle;
  }

  /** 更新装饰配件（核心方法） */
  private updateDecorations(ps: PlayerState, v: PlayerVisual, bodyColor: number, now: number) {
    // ===== 清空所有装饰容器 =====
    v.backDecoration.removeChildren();
    v.headDecoration.removeChildren();
    v.effectDecoration.removeChildren();

    // ===== 获取皮肤配置 =====
    const skinConfig = this.getSkinConfig(ps.skinId ?? SKIN_SYSTEM_CONFIG.defaultSkinId);
    
    // 如果皮肤没有装饰配件，直接返回
    if (!skinConfig.decorations || skinConfig.decorations.length === 0) {
      return;
    }

    // ===== 绘制装饰配件 =====
    for (const deco of skinConfig.decorations) {
      const decoGfx = new Graphics();
      const offsetY = deco.offsetY ?? 0;
      
      // 根据装饰类型绘制
      switch (deco.type) {
        case 'horn': {
          // 恶魔角（两个明显的弯角）
          const animOffset = Math.sin(now / 800 * Math.PI * 2) * 1; // 微微晃动
          const baseY = offsetY;
          // 左角 - 弯曲向外的三角形状
          decoGfx.moveTo(-5, baseY + animOffset)
            .lineTo(-9, baseY - 8 + animOffset) // 外侧尖点
            .lineTo(-2, baseY - 6 + animOffset) // 内侧连接点
            .closePath()
            .fill({ color: deco.color });
          decoGfx.moveTo(-5, baseY + animOffset)
            .lineTo(-9, baseY - 8 + animOffset)
            .stroke({ color: deco.color, width: 1.5 });
          // 右角
          decoGfx.moveTo(5, baseY + animOffset)
            .lineTo(9, baseY - 8 + animOffset) // 外侧尖点
            .lineTo(2, baseY - 6 + animOffset) // 内侧连接点
            .closePath()
            .fill({ color: deco.color });
          decoGfx.moveTo(5, baseY + animOffset)
            .lineTo(9, baseY - 8 + animOffset)
            .stroke({ color: deco.color, width: 1.5 });
          break;
        }
        case 'halo': {
          // 天使光环（更明显的椭圆形光环）
          const animOffset = Math.sin(now / 1000 * Math.PI * 2) * 2; // 轻微浮动
          const tilt = Math.sin(now / 2000 * Math.PI * 2) * 0.15; // 微微倾斜
          const baseY = offsetY;
          decoGfx.ellipse(0, baseY + animOffset, 14, 5) // 更大的椭圆
            .stroke({ color: deco.color, width: 3 }); // 更粗的线条
          // 光晕效果
          decoGfx.ellipse(0, baseY + animOffset, 16, 6)
            .stroke({ color: deco.color, width: 1, alpha: 0.5 });
          break;
        }
        case 'crown': {
          // 皇冠（三尖皇冠）
          const animOffset = Math.sin(now / 1200 * Math.PI * 2) * 0.5;
          const baseY = offsetY;
          // 填充皇冠形状
          decoGfx.moveTo(-10, baseY + animOffset)
            .lineTo(-7, baseY - 5 + animOffset) // 左尖
            .lineTo(-4, baseY - 2 + animOffset)
            .lineTo(0, baseY - 8 + animOffset) // 中尖（最高）
            .lineTo(4, baseY - 2 + animOffset)
            .lineTo(7, baseY - 5 + animOffset) // 右尖
            .lineTo(10, baseY + animOffset)
            .closePath()
            .fill({ color: deco.color });
          decoGfx.moveTo(-10, baseY + animOffset)
            .lineTo(10, baseY + animOffset)
            .stroke({ color: deco.color, width: 2 });
          break;
        }
        case 'hoodie': {
          // 帽衫（帽兜造型）
          const animOffset = Math.sin(now / 1500 * Math.PI * 2) * 0.3;
          const baseY = offsetY;
          // 帽兜轮廓
          decoGfx.moveTo(-10, baseY + 2 + animOffset)
            .quadraticCurveTo(-8, baseY - 4 + animOffset, -4, baseY - 8 + animOffset)
            .quadraticCurveTo(0, baseY - 10 + animOffset, 4, baseY - 8 + animOffset)
            .quadraticCurveTo(8, baseY - 4 + animOffset, 10, baseY + 2 + animOffset)
            .closePath()
            .fill({ color: deco.color });
          decoGfx.moveTo(-10, baseY + 2 + animOffset)
            .quadraticCurveTo(-8, baseY - 4 + animOffset, -4, baseY - 8 + animOffset)
            .quadraticCurveTo(0, baseY - 10 + animOffset, 4, baseY - 8 + animOffset)
            .quadraticCurveTo(8, baseY - 4 + animOffset, 10, baseY + 2 + animOffset)
            .stroke({ color: deco.color, width: 1.5 });
          break;
        }
        case 'ninja': {
          // 忍者面罩（覆盖下半脸的矩形）
          decoGfx.rect(-7, offsetY - 2, 14, 6) // 覆盖下半脸
            .fill({ color: deco.color });
          decoGfx.rect(-7, offsetY - 2, 14, 6)
            .stroke({ color: deco.color, width: 1 });
          break;
        }
        case 'headband': {
          // 忍者头带（横线+尾巴）
          const animOffset = Math.sin(now / 900 * Math.PI * 2) * 3; // 尾巴晃动
          const baseY = offsetY;
          // 主带子
          decoGfx.rect(-9, baseY - 1.5, 18, 3)
            .fill({ color: deco.color });
          // 后面的飘带尾巴
          decoGfx.moveTo(9, baseY)
            .quadraticCurveTo(12, baseY - 2 + animOffset, 14, baseY + 3 + animOffset)
            .stroke({ color: deco.color, width: 2 });
          decoGfx.moveTo(9, baseY)
            .quadraticCurveTo(12, baseY + 2 - animOffset, 14, baseY - 3 - animOffset)
            .stroke({ color: deco.color, width: 2 });
          break;
        }
        case 'rabbit_ear': {
          // 兔耳（两个长椭圆耳朵）
          const animOffset = Math.sin(now / 1100 * Math.PI * 2) * 2; // 耳朵晃动
          const baseY = offsetY;
          // 左耳 - 向左倾斜的椭圆
          decoGfx.ellipse(-5, baseY - 10 + animOffset, 3, 10) // 更长的椭圆
            .fill({ color: deco.color });
          decoGfx.ellipse(-5, baseY - 10 + animOffset, 3, 10)
            .stroke({ color: deco.color, width: 1 });
          // 右耳 - 向右倾斜
          decoGfx.ellipse(5, baseY - 10 - animOffset, 3, 10)
            .fill({ color: deco.color });
          decoGfx.ellipse(5, baseY - 10 - animOffset, 3, 10)
            .stroke({ color: deco.color, width: 1 });
          // 内耳粉色
          decoGfx.ellipse(-5, baseY - 8 + animOffset, 2, 6)
            .fill({ color: 0xFFCCCC, alpha: 0.7 });
          decoGfx.ellipse(5, baseY - 8 - animOffset, 2, 6)
            .fill({ color: 0xFFCCCC, alpha: 0.7 });
          break;
        }
        case 'wing': {
          // 翅膀（更大的羽毛状翅膀）
          const animOffset = Math.sin(now / 600 * Math.PI * 2) * 4; // 扇动动画
          const baseY = offsetY;
          // 左翅膀 - 更大的羽毛形状
          decoGfx.moveTo(-3, baseY)
            .quadraticCurveTo(-12, baseY - 10 + animOffset, -18, baseY - 8 + animOffset) // 上边缘
            .quadraticCurveTo(-20, baseY + animOffset, -18, baseY + 5 + animOffset) // 外侧
            .quadraticCurveTo(-12, baseY + 3 + animOffset, -3, baseY + 2) // 下边缘
            .closePath()
            .fill({ color: deco.color, alpha: 0.85 });
          decoGfx.moveTo(-3, baseY)
            .quadraticCurveTo(-12, baseY - 10 + animOffset, -18, baseY - 8 + animOffset)
            .stroke({ color: deco.color, width: 1.5 });
          // 右翅膀
          decoGfx.moveTo(3, baseY)
            .quadraticCurveTo(12, baseY - 10 - animOffset, 18, baseY - 8 - animOffset) // 上边缘
            .quadraticCurveTo(20, baseY - animOffset, 18, baseY + 5 - animOffset) // 外侧
            .quadraticCurveTo(12, baseY + 3 - animOffset, 3, baseY + 2) // 下边缘
            .closePath()
            .fill({ color: deco.color, alpha: 0.85 });
          decoGfx.moveTo(3, baseY)
            .quadraticCurveTo(12, baseY - 10 - animOffset, 18, baseY - 8 - animOffset)
            .stroke({ color: deco.color, width: 1.5 });
          break;
        }
      }

      // 根据装饰位置添加到对应容器
      if (deco.position === 'head') {
        v.headDecoration.addChild(decoGfx);
      } else if (deco.position === 'back') {
        v.backDecoration.addChild(decoGfx);
      } else if (deco.position === 'face') {
        v.headDecoration.addChild(decoGfx); // 面部装饰也在头部容器
      }
    }
  }

  /** 绘制装饰形状 */
  private drawDecorationShape(g: Graphics, decoConfig: DecorationConfig, skinColor: number, now: number) {
    const color = decoConfig.color;
    const alpha = decoConfig.alpha ?? 1;
    const x = decoConfig.offsetX;
    const y = decoConfig.offsetY;
    const size = decoConfig.size;

    // 动画偏移（如翅膀扇动）
    let animOffset = 0;
    if (decoConfig.animated && decoConfig.animationCycle) {
      animOffset = Math.sin(now / decoConfig.animationCycle * Math.PI * 2) * (decoConfig.animationRange ?? 0);
    }

    // 根据形状类型绘制
    if (!decoConfig.shapeData) {
      // 默认圆形
      g.circle(x, y + animOffset, size).fill({ color, alpha });
    } else {
      const shapeData = decoConfig.shapeData;

      if (shapeData.shape === 'arc') {
        // 弧形（光环）
        const lineWidth = shapeData.lineWidth ?? 2;
        g.arc(x, y + animOffset, size, 0, Math.PI, false).stroke({ color, width: lineWidth, alpha });
      } else if (shapeData.shape === 'rect') {
        // 矩形
        g.rect(x - size / 2, y - size / 2 + animOffset, size, size).fill({ color, alpha });
        if (shapeData.stroke && shapeData.strokeColor) {
          g.rect(x - size / 2, y - size / 2 + animOffset, size, size).stroke({ color: shapeData.strokeColor, width: 1 });
        }
      } else if (shapeData.shape === 'custom' && shapeData.points) {
        // 自定义多边形（恶魔角、皇冠等）
        g.poly(shapeData.points.map(p => ({ x: p.x + x, y: p.y + y + animOffset }))).fill({ color, alpha });
      }
    }

    // 辅助颜色装饰（多色）
    if (decoConfig.secondaryColor) {
      // 可以在主装饰上叠加辅助色（简化处理）
      // 例如：恶魔角的内层颜色
    }
  }

  /** 绘制血条 */
  private drawHealthBar(ps: PlayerState, v: PlayerVisual) {
    v.healthBar.clear();

    if (ps.alive && ps.hp !== undefined && ps.maxHp !== undefined) {
      const healthPercent = Math.max(0, Math.min(1, ps.hp / ps.maxHp));

      // 根据血量百分比选择颜色
      let healthColor: number = HEALTH_CONFIG.healthBar.fullColor;
      if (healthPercent <= 0.3) {
        healthColor = HEALTH_CONFIG.healthBar.lowColor;
      } else if (healthPercent <= 0.6) {
        healthColor = HEALTH_CONFIG.healthBar.halfColor;
      }

      const barX = -HEALTH_CONFIG.healthBar.width / 2;
      const barY = HEALTH_CONFIG.healthBar.offsetY;

      v.healthBar.rect(barX, barY, HEALTH_CONFIG.healthBar.width, HEALTH_CONFIG.healthBar.height).fill({ color: 0x1a1a1a, alpha: 0.8 });
      const filledWidth = HEALTH_CONFIG.healthBar.width * healthPercent;
      if (filledWidth > 0) {
        v.healthBar.rect(barX, barY, filledWidth, HEALTH_CONFIG.healthBar.height).fill({ color: healthColor });
      }
      v.healthBar.rect(barX, barY, HEALTH_CONFIG.healthBar.width, HEALTH_CONFIG.healthBar.height).stroke({ color: 0x333333, width: 1 });

      v.healthBar.scale.x = ps.facing;
      v.nickname.scale.x = ps.facing;
    }
  }

  /** 更新皮肤特效 */
  private updateSkinEffects(ps: PlayerState, v: PlayerVisual, now: number) {
    const skinConfig = this.getSkinConfig(ps.skinId ?? SKIN_SYSTEM_CONFIG.defaultSkinId);

    // 霓虹发光特效（呼吸动画）
    if (v.glowContainer && skinConfig.effects.type === 'neon_glow') {
      const glowIntensity = 0.2 + Math.sin(now / 500) * 0.1;
      v.glowContainer.alpha = glowIntensity;
    }

    // 粒子拖尾特效（跟随移动）
    if (v.particleContainer && (skinConfig.effects.type === 'particle_trail' || skinConfig.effects.type === 'flame')) {
      v.particleContainer.removeChildren();

      const speed = Math.abs(ps.vx);
      if (speed > 1 && ps.alive) {
        const particleCount = Math.floor(speed * (skinConfig.effects.particleCount ?? 3));
        const particleColor = skinConfig.colors.glow ?? skinConfig.colors.primary ?? 0xffffff;

        for (let i = 0; i < particleCount; i++) {
          const particle = new Graphics();
          const offsetX = -ps.facing * i * 5;
          const offsetY = Math.random() * 10 - 5;
          const size = (skinConfig.effects.particleSize ?? 3) * (1 - i / particleCount);

          particle.circle(offsetX, offsetY - PLAYER_H / 2, size).fill({ color: particleColor, alpha: 0.6 - i * 0.1 });
          v.particleContainer.addChild(particle);
        }
      }
    }
  }

  /** 获取装饰皮肤配置 */
  private getDecorationSkin(skinId: string): DecorationSkin | undefined {
    return DECORATION_SKINS.find((s) => s.id === skinId);
  }

  /** 计算攻击动画曲线（前摇快 → 判定帧最快 → 后摇缓慢） */
  private calculateAttackAnimation(weapon: WeaponType, progress: number, visualCfg: WeaponVisualConfig): number {
    const windupRatio = visualCfg.windupTime / (visualCfg.windupTime + visualCfg.hitTime + visualCfg.recoveryTime);
    const hitRatio = visualCfg.hitTime / (visualCfg.windupTime + visualCfg.hitTime + visualCfg.recoveryTime);

    let angle = 0;
    const baseAngle = Math.PI * 0.1; // 前摇起始角度

    if (progress < windupRatio) {
      // 前摇：快速后拉蓄力
      const p = progress / windupRatio;
      angle = baseAngle - p * 0.3; // 后拉动作
    } else if (progress < windupRatio + hitRatio) {
      // 判定帧：极快速挥击
      const p = (progress - windupRatio) / hitRatio;
      const swingArc = visualCfg.swingArc ?? Math.PI * 0.4;
      // 使用 ease-out 曲线（前快后慢）
      const easeOut = 1 - Math.pow(1 - p, 2);
      angle = baseAngle - 0.3 + easeOut * (swingArc + 0.3);
    } else {
      // 后摇：缓慢回收
      const p = (progress - windupRatio - hitRatio) / (1 - windupRatio - hitRatio);
      const swingArc = visualCfg.swingArc ?? Math.PI * 0.4;
      // 使用 ease-in 曲线（前慢后快）
      const easeIn = Math.pow(p, 1.5);
      angle = baseAngle + swingArc - easeIn * swingArc;
    }

    return angle;
  }

  private drawWeaponIcon(g: Graphics, weapon: WeaponType, x: number, y: number, angle: number = 0) {
    // ===== 检查是否为拳头（特殊处理） =====
    if (weapon === 'fist') {
      const visualCfg = WEAPON_VISUAL_CONFIGS[weapon];
      const color = visualCfg.color;

      if (angle === 0) {
        // 无旋转：圆形拳头
        g.circle(x + 2, y, visualCfg.width / 2).fill({ color });
        g.circle(x + 2, y, visualCfg.width / 2).stroke({ color: 0x999999, width: 1 });
      } else {
        // 有旋转：圆形拳头（不依赖旋转）
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const fistCenter = {
          rx: x + 2 * cos,
          ry: y + 2 * sin
        };
        g.circle(fistCenter.rx, fistCenter.ry, visualCfg.width / 2).fill({ color });
        g.circle(fistCenter.rx, fistCenter.ry, visualCfg.width / 2).stroke({ color: 0x999999, width: 1 });
      }
      return;
    }

    // ===== 映射到枪械类型 =====
    const gunType = mapWeaponToGun(weapon);
    if (!gunType) return;

    const gunCfg = GUN_CONFIGS[gunType];

    // PixiJS v8：使用Matrix变换替代save/translate/rotate/restore
    // 持握时的武器尺寸比地面稍小（更适合手持）
    const scale = 0.7;
    const len = gunCfg.length * scale;
    const height = gunCfg.height * scale;

    if (angle === 0) {
      // ===== 无旋转版本：直接绘制 =====
      this.drawGunAtPosition(g, gunType, gunCfg, x, y, len, height, 1);
    } else {
      // ===== 有旋转版本：计算旋转后的坐标 =====
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      // 辅助函数：旋转点(px, py)并加上偏移
      const rotatePoint = (px: number, py: number) => ({
        rx: x + px * cos - py * sin,
        ry: y + px * sin + py * cos
      });

      // 绘制旋转后的枪械（简化为线条，避免复杂的旋转计算）
      switch (gunType) {
        case 'pistol': {
          // 手枪：小巧线条
          const start = rotatePoint(0, 0);
          const end = rotatePoint(len * 0.7, 0);
          g.moveTo(start.rx, start.ry).lineTo(end.rx, end.ry).stroke({ color: gunCfg.bodyColor, width: 3 });
          // 握把
          const gripStart = rotatePoint(len * 0.15, height * 0.5);
          const gripEnd = rotatePoint(len * 0.15, height * 1.3);
          g.moveTo(gripStart.rx, gripStart.ry).lineTo(gripEnd.rx, gripEnd.ry).stroke({ color: gunCfg.accentColor, width: 2 });
          break;
        }

        case 'smg':
        case 'rifle':
        case 'sniper': {
          // 长枪：细长线条
          const start = rotatePoint(0, 0);
          const end = rotatePoint(len, 0);
          g.moveTo(start.rx, start.ry).lineTo(end.rx, end.ry).stroke({ color: gunCfg.bodyColor, width: 4 });
          // 瞄准镜（狙击枪）
          if (gunType === 'sniper') {
            const scopeStart = rotatePoint(len * 0.15, -height * 0.5);
            const scopeEnd = rotatePoint(len * 0.4, -height * 0.5);
            g.moveTo(scopeStart.rx, scopeStart.ry).lineTo(scopeEnd.rx, scopeEnd.ry).stroke({ color: gunCfg.scopeColor ?? 0xC0C0C0, width: 2 });
          }
          break;
        }

        case 'shotgun': {
          // 霰弹枪：粗线条
          const start = rotatePoint(0, 0);
          const end = rotatePoint(len, 0);
          g.moveTo(start.rx, start.ry).lineTo(end.rx, end.ry).stroke({ color: gunCfg.accentColor, width: 5 });
          break;
        }

        case 'launcher': {
          // 榴弹发射器：短粗线条+大口径圆形
          const start = rotatePoint(0, 0);
          const end = rotatePoint(len * 0.6, 0);
          g.moveTo(start.rx, start.ry).lineTo(end.rx, end.ry).stroke({ color: gunCfg.bodyColor, width: 4 });
          // 大口径枪口
          const muzzlePos = rotatePoint(len * 0.8, 0);
          g.circle(muzzlePos.rx, muzzlePos.ry, height * 0.4).fill({ color: gunCfg.bodyColor });
          break;
        }
      }
    }
  }

  /** 绘制枪械在指定位置（无旋转版本） */
  private drawGunAtPosition(
    g: Graphics,
    gunType: GunType,
    gunCfg: GunConfig,
    x: number,
    y: number,
    len: number,
    height: number,
    facing: number = 1
  ) {
    // 根据枪械类型绘制不同的外观（与地面武器类似，但尺寸更小）
    switch (gunType) {
      case 'pistol': {
        // 手枪：小巧紧凑，单手持握
        // 枪身（深灰色）
        g.rect(x, y - height / 2, len * 0.7 * facing, height).fill({ color: gunCfg.bodyColor });
        // 枪管（黑色，短）
        g.rect(x + len * 0.7 * facing, y - height / 3, len * 0.3 * facing, height * 0.6).fill({ color: gunCfg.accentColor });
        // 握把（黑色，紧凑型）
        g.rect(x + len * 0.15 * facing, y + height / 2, height * 0.4 * facing, height * 0.8).fill({ color: gunCfg.accentColor });
        // 滑套高亮
        g.rect(x, y - height / 2, len * 0.5 * facing, 2).fill({ color: 0xffffff, alpha: 0.15 });
        break;
      }

      case 'smg': {
        // 冲锋枪：直弹匣，细长
        // 枪身（黑色）
        g.rect(x, y - height / 3, len * facing, height * 0.5).fill({ color: gunCfg.bodyColor });
        // 直弹匣（深灰色）
        g.rect(x + len * 0.4 * facing, y, height * 0.3 * facing, height * 1.2).fill({ color: gunCfg.accentColor });
        // 握把（黑色）
        g.rect(x + len * 0.2 * facing, y + height / 3, height * 0.4 * facing, height * 0.8).fill({ color: gunCfg.bodyColor });
        break;
      }

      case 'shotgun': {
        // 霰弹枪：粗枪管，厚重
        // 枪管（黑色，最粗）
        g.rect(x, y - height / 2, len * 0.7 * facing, height).fill({ color: gunCfg.accentColor });
        // 泵动护木（金属灰）
        g.rect(x + len * 0.35 * facing, y - height / 3, len * 0.2 * facing, height * 0.6).fill({ color: 0x707070 });
        // 枪托（深棕色）
        g.rect(x + len * 0.7 * facing, y - height / 4, len * 0.3 * facing, height * 0.5).fill({ color: gunCfg.bodyColor });
        break;
      }

      case 'rifle': {
        // 突击步枪：弧形弹匣
        // 枪身（军绿色）
        g.rect(x, y - height / 3, len * facing, height * 0.5).fill({ color: gunCfg.bodyColor });
        // 弧形弹匣（黑色）
        g.moveTo(x + len * 0.4 * facing, y)
          .lineTo(x + len * 0.4 * facing + height * 0.3 * facing, y + height * 0.2)
          .lineTo(x + len * 0.4 * facing + height * 0.3 * facing, y + height * 1.5)
          .lineTo(x + len * 0.4 * facing, y + height * 1.2)
          .fill({ color: gunCfg.accentColor });
        // 握把（黑色）
        g.rect(x + len * 0.35 * facing, y + height / 3, height * 0.4 * facing, height * 0.6).fill({ color: gunCfg.accentColor });
        break;
      }

      case 'sniper': {
        // 狙击枪：超长枪管+瞄准镜
        // 枪身（黑色，纤细）
        g.rect(x, y - height / 3, len * facing, height * 0.4).fill({ color: gunCfg.bodyColor });
        // 瞄准镜（银色）
        g.rect(x + len * 0.15 * facing, y - height * 0.8, len * 0.25 * facing, height * 0.35).fill({ color: gunCfg.scopeColor ?? 0xC0C0C0 });
        // 瞄准镜镜头（高亮）
        g.circle(x + len * 0.275 * facing, y - height * 0.65, height * 0.15).fill({ color: 0xffffff, alpha: 0.3 });
        // 枪托（深色）
        g.rect(x + len * 0.85 * facing, y - height / 4, len * 0.15 * facing, height * 0.5).fill({ color: gunCfg.accentColor });
        break;
      }

      case 'launcher': {
        // 榴弹发射器：短粗+大口径
        // 枪身（深灰色）
        g.rect(x, y - height / 2, len * 0.6 * facing, height).fill({ color: gunCfg.bodyColor });
        // 大口径枪口
        g.circle(x + len * 0.8 * facing, y, height * 0.5).fill({ color: gunCfg.bodyColor });
        g.circle(x + len * 0.8 * facing, y, height * 0.3).fill({ color: 0x1A1A1A });
        // 转轮式弹仓（橙色）
        g.rect(x + len * 0.1 * facing, y + height / 4, len * 0.3 * facing, height * 0.4).fill({ color: gunCfg.accentColor });
        break;
      }
    }
  }

  private parseColor(hex: string): number {
    return parseInt(hex.replace('#', ''), 16);
  }

  // ===== 命中反馈系统方法 =====

  /** 更新粒子特效 */
  private updateParticles() {
    this.debugGfx.clear(); // 使用 debugGfx 绘制粒子（临时）

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.2; // 微弱重力
      p.vx *= 0.98; // 空气阻力
      p.life--;

      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      // 粒子淡出
      const alpha = p.life / p.maxLife;
      const size = p.size * alpha;

      this.debugGfx.circle(p.x, p.y, size).fill({ color: p.color, alpha: alpha * 0.8 });
    }
  }

  /** 更新冲击波特效 */
  private updateShockwaves() {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += (sw.maxRadius - sw.radius) * 0.15; // 快速扩散
      sw.alpha -= 0.05;
      sw.life--;

      if (sw.life <= 0 || sw.alpha <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }

      // 冲击波绘制（多层圆环）
      this.debugGfx.circle(sw.x, sw.y, sw.radius).stroke({ color: sw.color, width: 3, alpha: sw.alpha });
      this.debugGfx.circle(sw.x, sw.y, sw.radius * 0.7).stroke({ color: sw.color, width: 2, alpha: sw.alpha * 0.6 });
      this.debugGfx.circle(sw.x, sw.y, sw.radius * 0.4).fill({ color: 0xffffff, alpha: sw.alpha * 0.3 });
    }
  }

  /** 生成命中粒子（近战/远程） */
  spawnHitParticles(x: number, y: number, weapon: WeaponType, count?: number) {
    const feedbackCfg = HIT_FEEDBACK_CONFIGS[weapon];
    const particleCount = count ?? feedbackCfg.particleCount;

    for (let i = 0; i < particleCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 4 + 2;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed - 2; // 向上偏移

      this.particles.push({
        x,
        y,
        vx,
        vy,
        color: feedbackCfg.particleColor,
        life: 30 + Math.random() * 20,
        maxLife: 50,
        size: 3 + Math.random() * 2,
      });
    }
  }

  /** 生成手雷爆炸冲击波 */
  spawnShockwave(x: number, y: number) {
    const feedbackCfg = HIT_FEEDBACK_CONFIGS['grenade'];

    // 主冲击波
    this.shockwaves.push({
      x,
      y,
      radius: 0,
      maxRadius: 70,
      color: feedbackCfg.particleColor,
      alpha: 0.8,
      life: 20,
    });

    // 副冲击波（更淡）
    this.shockwaves.push({
      x,
      y,
      radius: 0,
      maxRadius: 90,
      color: 0xffffff,
      alpha: 0.4,
      life: 25,
    });

    // 高亮闪光（快速）
    this.shockwaves.push({
      x,
      y,
      radius: 0,
      maxRadius: 50,
      color: 0xffffff,
      alpha: 1.0,
      life: 10,
    });
  }

  /** 触发命中反馈（由GameEngine调用） */
  triggerHitFeedback(
    victimX: number,
    victimY: number,
    weapon: WeaponType,
    shakeIntensity?: number,
  ) {
    const feedbackCfg = HIT_FEEDBACK_CONFIGS[weapon];

    // 粒子飞溅
    this.spawnHitParticles(victimX, victimY + PLAYER_H / 2, weapon);

    // 震屏效果
    const shake = shakeIntensity ?? feedbackCfg.shakeIntensity;
    if (shake > 0) {
      this.setShake(shake);
    }

    // 特殊武器特效
    if (weapon === 'grenade') {
      this.spawnShockwave(victimX, victimY + PLAYER_H / 2);
    }
  }

  /** 触发击杀特效（角色碎裂消散） */
  triggerKillEffect(x: number, y: number, color: PlayerState['color']) {
    const bodyColor = this.parseColor(color);

    // 大量粒子扩散
    for (let i = 0; i < 25; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 6 + 3;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed - 4;

      this.particles.push({
        x,
        y: y + PLAYER_H / 2,
        vx,
        vy,
        color: bodyColor,
        life: 40 + Math.random() * 30,
        maxLife: 70,
        size: 4 + Math.random() * 3,
      });
    }

    // 扩散冲击波（击杀特效）
    this.shockwaves.push({
      x,
      y: y + PLAYER_H / 2,
      radius: 0,
      maxRadius: 60,
      color: bodyColor,
      alpha: 0.6,
      life: 15,
    });

    // 震屏
    this.setShake(1.5);
  }

  /** 性能优化：限制粒子数量（防止掉帧） */
  private limitParticles() {
    const MAX_PARTICLES = 200;
    if (this.particles.length > MAX_PARTICLES) {
      this.particles.splice(0, this.particles.length - MAX_PARTICLES);
    }
  }

  /** 获取皮肤配置（辅助方法） */
  private getSkinConfig(skinId: string): SkinConfig {
    // 从免费皮肤列表查找
    const freeSkin = FREE_SKINS.find((s: SkinConfig) => s.id === skinId);
    if (freeSkin) return freeSkin;

    // 从付费皮肤列表查找
    const paidSkin = PAID_SKINS.find((s: SkinConfig) => s.id === skinId);
    if (paidSkin) return paidSkin;

    // 未找到则返回默认皮肤
    return FREE_SKINS[0];
  }
}
