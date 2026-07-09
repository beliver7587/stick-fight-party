/**
 * 操控面板 - 虚拟摇杆 + 跳跃/攻击按钮
 * 输入上报频率：10Hz
 */
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store/gameStore.ts';
import { network } from '../network/socket.ts';
import type { PlayerInput, PlayerState, Player } from '@shared/types';
import { GAME_CONFIG, WEAPON_CONFIGS } from '@shared/types';
import { FREE_SKINS, PAID_SKINS, type SkinConfig, SKIN_ID_MAP } from '@shared/skin-config';
import { STICKMAN_CONFIG } from '@shared/stickman-config';

export default function Control() {
  const { gameState, myPlayerId, room, lastKillMsg, mySkinId, selectMySkin } = useStore();
  const [moveX, setMoveX] = useState(0);
  const moveXRef = useRef(0);
  const jumpQueueRef = useRef(false);
  const attackQueueRef = useRef(false);
  const dropQueueRef = useRef(false); // 下跳输入队列（边沿触发）

  // 皮肤选择面板状态
  const [showSkinPicker, setShowSkinPicker] = useState(false);
  const [animTime, setAnimTime] = useState(0);
  const animationRef = useRef<number>(0);

  // 下跳状态追踪（用于边沿触发检测）
  const lastDropStateRef = useRef(false); // 上一帧摇杆是否向下75%阈值

  // 我的角色状态
  const myState = gameState?.players.find((p: PlayerState) => p.id === myPlayerId);
  const myInfo = room?.players.find((p: Player) => p.id === myPlayerId);
  const isDead = myState && !myState.alive;
  const isInvincible = myState && myState.invincibleUntil > Date.now();

  // 当前选中的皮肤配置
  const currentSkin = SKIN_ID_MAP[mySkinId] || SKIN_ID_MAP['free_red'];

  // 待机动画：呼吸起伏 + 手脚微晃
  useEffect(() => {
    if (!showSkinPicker) return;
    const animate = () => {
      setAnimTime(Date.now());
      animationRef.current = requestAnimationFrame(animate);
    };
    animationRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationRef.current);
  }, [showSkinPicker]);

  // 10Hz 上报输入
  useEffect(() => {
    const interval = setInterval(() => {
      const input: PlayerInput = {
        moveX: moveXRef.current,
        jump: jumpQueueRef.current,
        attack: attackQueueRef.current,
        drop: dropQueueRef.current, // 下跳输入上报
      };
      network.sendInput(input);
      // 边沿事件消费
      jumpQueueRef.current = false;
      attackQueueRef.current = false;
      dropQueueRef.current = false; // 清空下跳队列
    }, 1000 / GAME_CONFIG.inputSendRate);
    return () => clearInterval(interval);
  }, []);

  const handleMove = (x: number) => {
    // 方向键直接传递 -1/0/1，无需阈值处理
    moveXRef.current = x;
    setMoveX(x);
  };

  const handleJoystickMove = (angle: number, intensity: number) => {
    // 360°摇杆输入（angle: 0-360度, intensity: 0-1强度）
    // 游戏目前只支持水平移动，提取水平分量
    const horizontalIntensity = Math.cos(angle * Math.PI / 180) * intensity;

    // 死区阈值：小于0.15的输入视为静止
    const deadzone = 0.15;
    if (Math.abs(horizontalIntensity) < deadzone) {
      moveXRef.current = 0;
      setMoveX(0);
    } else {
      // 映射到 -1 到 1 范围
      const moveValue = Math.sign(horizontalIntensity) * Math.min(Math.abs(horizontalIntensity) * 1.5, 1);
      moveXRef.current = moveValue;
      setMoveX(moveValue > 0 ? 1 : -1);
    }

    // ===== 下跳检测（向下75%阈值，边沿触发） =====
    // 检测摇杆是否向下：角度在225-315度之间（下方向），强度>=0.75
    // 角度计算：右=0，上=90，左=180，下=270
    const isDownDirection = angle >= 225 && angle <= 315; // 向下方向（南）
    const isDownThreshold = intensity >= GAME_CONFIG.dropJoystickThreshold; // 75%阈值
    const currentDropState = isDownDirection && isDownThreshold;

    // 边沿触发：仅当从「非下划」变为「下划到底」时触发一次
    if (currentDropState && !lastDropStateRef.current) {
      dropQueueRef.current = true; // 触发下跳
      if (navigator.vibrate) navigator.vibrate(10); // 轻微震动反馈
      console.log('[摇杆] 下跳触发 => 角度:', angle, '强度:', intensity);
    }

    // 更新状态追踪
    lastDropStateRef.current = currentDropState;
  };

  const handleJump = () => {
    jumpQueueRef.current = true;
    if (navigator.vibrate) navigator.vibrate(15);
  };

  const handleAttack = () => {
    attackQueueRef.current = true;
    if (navigator.vibrate) navigator.vibrate(20);
  };

  // 倒计时
  const time = gameState?.time ?? GAME_CONFIG.matchDuration;
  const mins = Math.floor(time / 60000);
  const secs = Math.floor((time % 60000) / 1000);
  const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;

  // 我的击杀数（从 gameState 推断不了，从 room 推断）
  // 注：实际击杀数由房主端 onKill 维护，移动端通过 kill_event 累计
  const myKills = myInfo?.kills ?? 0;

  return (
    <div className="w-full h-full flex select-none landscape-layout">
      {/* 顶部状态栏（横屏顶部） */}
      <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-4 py-2 safe-top bg-ink-900/80 backdrop-blur-md border-b border-ink-700">
        <div className="flex items-center gap-2">
          {/* 皮肤选择按钮 */}
          <button
            className="flex items-center gap-1 px-2 py-1 rounded bg-ink-800 hover:bg-ink-700 active:bg-ink-600 transition-colors border border-ink-600"
            onClick={() => setShowSkinPicker(true)}
          >
            <div className="w-4 h-4 rounded-full" style={{ background: `#${currentSkin.baseColor.toString(16).padStart(6, '0')}` }} />
            <span className="text-xs text-white">皮肤</span>
          </button>
          <div className="w-3 h-3 rounded-full" style={{ background: myInfo?.color }} />
          <span className="text-sm text-white">{myInfo?.nickname}</span>
        </div>
        <div className={`font-display text-xl tracking-wider ${time < 60000 ? 'text-accent-red' : 'text-accent-yellow'}`}>
          {timeStr}
        </div>
        <div className="text-right">
          <div className="font-display text-lg text-accent-yellow leading-none">{myKills}</div>
          <div className="text-[10px] text-ink-600">击杀</div>
        </div>
      </div>

      {/* 中部：状态提示 */}
      <div className="flex-1 relative flex items-center justify-center pointer-events-none">
        {/* 死亡提示 */}
        {isDead && (
          <div className="text-center animate-pulse">
            <div className="font-display text-4xl text-accent-red text-glow mb-2">已阵亡</div>
            <div className="text-sm text-ink-600">2.5秒后复活...</div>
          </div>
        )}
        {/* 无敌提示 */}
        {isInvincible && !isDead && (
          <div className="absolute top-12 left-1/2 -translate-x-1/2 text-xs text-accent-cyan bg-ink-900/60 px-3 py-1 rounded-full">
            无敌中
          </div>
        )}
        {/* 暂停提示 */}
        {gameState?.paused && (
          <div className="text-center">
            <div className="font-display text-3xl text-accent-yellow text-glow">已暂停</div>
          </div>
        )}
        {/* 击杀提示 */}
        {lastKillMsg && (
          <div className="absolute top-12 left-1/2 -translate-x-1/2 bg-ink-900/70 backdrop-blur-sm border border-ink-700 rounded-lg px-4 py-2 text-sm">
            <span className="text-accent-yellow">{lastKillMsg.killer}</span>
            <span className="text-ink-600 mx-1">击杀</span>
            <span className="text-white">{lastKillMsg.victim}</span>
          </div>
        )}
        {/* 武器提示 */}
        {myState && (
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 bg-ink-900/70 backdrop-blur-sm border border-ink-700 rounded-lg px-4 py-1.5 text-sm">
            <span className="text-ink-600">武器：</span>
            <span className="text-accent-yellow font-medium">
              {WEAPON_CONFIGS[myState.weapon]?.name ?? '拳头'}
            </span>
            {myState.weaponAmmo > 0 && <span className="text-ink-600 ml-1">×{myState.weaponAmmo}</span>}
            {myState.weaponAmmo === -1 && <span className="text-accent-green ml-1">∞</span>}
          </div>
        )}
      </div>

      {/* 控制区（左摇杆 + 右按钮布局） */}
      <div className="absolute inset-0 pointer-events-none">
        {/* 左侧：360°虚拟摇杆（向右上方移动：距左边缘12vw，距底部18vh） */}
        <div className="absolute pointer-events-auto" style={{ left: '12vw', bottom: '18vh' }}>
          <VirtualJoystick onMove={handleJoystickMove} disabled={!!isDead} />
        </div>

        {/* 右侧：跳跃 + 攻击按钮（垂直排列，保持原位置） */}
        <div className="absolute right-8 bottom-8 safe-bottom flex flex-col gap-6 pointer-events-auto">
          {/* 跳跃按钮 */}
          <button
            className="ctrl-btn w-28 h-28 rounded-2xl bg-accent-blue/90 border-3 border-accent-blue active:scale-90 active:bg-accent-blue transition-all flex items-center justify-center font-display text-xl text-white shadow-xl"
            onTouchStart={(e) => { e.preventDefault(); handleJump(); }}
            onMouseDown={handleJump}
            disabled={!!isDead}
          >
            <div className="flex flex-col items-center gap-1">
              <svg className="w-10 h-10" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 4l-8 8h6v8h4v-8h6l-8-8z" />
              </svg>
              <span className="text-base font-bold">跳</span>
            </div>
          </button>

          {/* 攻击按钮 */}
          <button
            className="ctrl-btn w-32 h-32 rounded-2xl bg-accent-red/90 border-3 border-accent-red active:scale-90 active:bg-accent-red transition-all flex items-center justify-center font-display text-2xl text-white shadow-xl"
            onTouchStart={(e) => { e.preventDefault(); handleAttack(); }}
            onMouseDown={handleAttack}
            disabled={!!isDead}
          >
            <div className="flex flex-col items-center gap-1">
              <svg className="w-14 h-14" fill="currentColor" viewBox="0 0 24 24">
                <path d="M6.92 5L5 7v6l1.92 2H18l2-2V7l-2-2H6.92zM7 9h10v4H7V9z" />
              </svg>
              <span className="text-lg font-bold">攻击</span>
            </div>
          </button>
        </div>
      </div>

      {/* 移动方向指示（调试用，正式版可隐藏） */}
      {moveX !== 0 && (
        <div className="absolute bottom-2 left-4 text-xs text-ink-600">
          {moveX > 0 ? '→' : '←'}
        </div>
      )}

      {/* 皮肤选择面板（覆盖层） */}
      {showSkinPicker && (
        <div className="absolute inset-0 bg-ink-900/95 backdrop-blur-md z-50 flex flex-col">
          {/* 顶部标题栏 */}
          <div className="flex items-center justify-between px-4 py-3 bg-ink-800 border-b border-ink-700">
            <h2 className="font-display text-lg text-white">选择皮肤</h2>
            <button
              className="px-3 py-1 rounded bg-ink-700 hover:bg-ink-600 text-white text-sm"
              onClick={() => setShowSkinPicker(false)}
            >
              关闭
            </button>
          </div>

          {/* 皮肤选择区域 */}
          <div className="flex-1 overflow-y-auto p-4">
            {/* 基础颜色区 */}
            <div className="mb-6">
              <h3 className="font-display text-base tracking-wide mb-3 text-white">基础颜色</h3>
              <div className="grid grid-cols-4 gap-3">
                {FREE_SKINS.map(skin => (
                  <SkinCell
                    key={skin.skinId}
                    skin={skin}
                    isSelected={mySkinId === skin.skinId}
                    animTime={animTime}
                    onClick={() => selectMySkin(skin.skinId)}
                  />
                ))}
              </div>
            </div>

            {/* 特效皮肤区 */}
            <div className="mb-6">
              <h3 className="font-display text-base tracking-wide mb-3 text-white">特效皮肤</h3>
              <div className="grid grid-cols-3 gap-3">
                {PAID_SKINS.map(skin => (
                  <SkinCell
                    key={skin.skinId}
                    skin={skin}
                    isSelected={mySkinId === skin.skinId}
                    animTime={animTime}
                    onClick={() => selectMySkin(skin.skinId)}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** 皮肤格子组件 */
function SkinCell({
  skin,
  isSelected,
  animTime,
  onClick,
}: {
  skin: SkinConfig;
  isSelected: boolean;
  animTime: number;
  onClick: () => void;
}) {
  const glowColor = isSelected ? `#${skin.baseColor.toString(16).padStart(6, '0')}` : undefined;

  return (
    <div
      className={`relative bg-[#1a1a24] rounded-lg overflow-hidden transition-all ${
        isSelected ? 'border-2 border-white' : 'border border-ink-700'
      } ${glowColor ? `shadow-[0_0_12px_${glowColor}]` : ''}`}
      style={{ width: '80px', height: '100px' }}
      onClick={onClick}
    >
      {/* SVG 火柴人预览 */}
      <div className="flex items-center justify-center h-full p-2">
        <StickmanPreviewSVG skin={skin} animTime={animTime} />
      </div>

      {/* 皮肤名称 */}
      <div className="absolute bottom-1 left-1 right-1 text-xs text-center text-white truncate">
        {skin.name}
      </div>
    </div>
  );
}

/** 火柴人预览SVG组件 */
function StickmanPreviewSVG({ skin, animTime }: { skin: SkinConfig; animTime: number }) {
  // 火柴人比例参数（与游戏内一致）
  const HEAD_RADIUS = 8;
  const BODY_LENGTH = 32;
  const ARM_LENGTH = 20;
  const LEG_LENGTH = 10;

  // 待机动画参数
  const BREATH_CYCLE = 2000; // 呼吸周期 2秒
  const ARM_SWING_CYCLE = 1500; // 手臂晃动周期 1.5秒
  const LEG_SWING_CYCLE = 1800; // 腿部晃动周期 1.8秒

  // 计算动画偏移
  const breathScale = 1 + Math.sin(animTime / BREATH_CYCLE * Math.PI * 2) * 0.02; // 呼吸起伏 ±2%
  const armSwing = Math.sin(animTime / ARM_SWING_CYCLE * Math.PI * 2) * 3; // 手臂晃动 ±3px
  const legSwing = Math.sin(animTime / LEG_SWING_CYCLE * Math.PI * 2) * 2; // 腿部晃动 ±2px

  // 预览画布尺寸
  const width = 60;
  const height = 70;

  // 火柴人中心位置（占格子高度70%）
  const centerX = width / 2;
  const centerY = height * 0.4; // 居中偏上，预留底部文字空间

  // 火柴人颜色
  const color = `#${skin.baseColor.toString(16).padStart(6, '0')}`;

  // 缩放比例（适配预览画布）
  const scale = 0.7;

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {/* 火柴人身体 */}
      <g transform={`translate(${centerX}, ${centerY}) scale(${scale}, ${scale * breathScale})`}>
        {/* 头部 */}
        <circle cx={0} cy={-38} r={HEAD_RADIUS} fill={color} stroke={color} />

        {/* 躯干 */}
        <line x1={0} y1={-32} x2={0} y2={-10} stroke={color} strokeWidth={2.5} strokeLinecap="round" />

        {/* 左臂（带晃动） */}
        <line
          x1={0}
          y1={-32}
          x2={-10 + armSwing}
          y2={-22 + armSwing * 0.5}
          stroke={color}
          strokeWidth={2.5}
          strokeLinecap="round"
        />

        {/* 右臂（带晃动） */}
        <line
          x1={0}
          y1={-32}
          x2={10 - armSwing}
          y2={-22 - armSwing * 0.5}
          stroke={color}
          strokeWidth={2.5}
          strokeLinecap="round"
        />

        {/* 左腿（带晃动） */}
        <line
          x1={0}
          y1={-10}
          x2={-5 + legSwing}
          y2={0}
          stroke={color}
          strokeWidth={2.5}
          strokeLinecap="round"
        />

        {/* 右腿（带晃动） */}
        <line
          x1={0}
          y1={-10}
          x2={5 - legSwing}
          y2={0}
          stroke={color}
          strokeWidth={2.5}
          strokeLinecap="round"
        />
      </g>

      {/* 装饰配件 */}
      {skin.decorations.map((dec, index) => (
        <DecorationSVG
          key={index}
          decoration={dec}
          centerX={centerX}
          centerY={centerY}
          scale={scale}
          animTime={animTime}
        />
      ))}
    </svg>
  );
}

/** 装饰配件SVG组件 */
function DecorationSVG({
  decoration,
  centerX,
  centerY,
  scale,
  animTime,
}: {
  decoration: typeof FREE_SKINS[0]['decorations'][0];
  centerX: number;
  centerY: number;
  scale: number;
  animTime: number;
}) {
  const color = `#${decoration.color.toString(16).padStart(6, '0')}`;

  // 根据配件类型绘制不同的装饰
  switch (decoration.type) {
    case 'horn': {
      // 恶魔角：两个弯曲的角
      const hornOffsetX = decoration.offsetX || 0;
      const hornOffsetY = (decoration.offsetY || -46) * scale;
      const hornAnim = Math.sin(animTime / 2000 * Math.PI * 2) * 0.5;

      return (
        <g transform={`translate(${centerX + hornOffsetX}, ${centerY + hornOffsetY})`}>
          {/* 左角 */}
          <path
            d={`M -6 0 Q -8 -8 -4 -12`}
            stroke={color}
            strokeWidth={2}
            fill="none"
            transform={`rotate(${hornAnim})`}
          />
          {/* 右角 */}
          <path
            d={`M 6 0 Q 8 -8 4 -12`}
            stroke={color}
            strokeWidth={2}
            fill="none"
            transform={`rotate(${-hornAnim})`}
          />
        </g>
      );
    }

    case 'halo': {
      // 天使光环：金色圆环
      const haloOffsetY = (decoration.offsetY || -50) * scale;
      const haloAnim = Math.sin(animTime / 3000 * Math.PI * 2) * 0.3;

      return (
        <ellipse
          cx={centerX}
          cy={centerY + haloOffsetY}
          rx={10 * scale}
          ry={3 * scale}
          stroke={color}
          strokeWidth={1.5}
          fill="none"
          transform={`rotate(${haloAnim}, ${centerX}, ${centerY + haloOffsetY})`}
        />
      );
    }

    case 'crown': {
      // 皇冠：三个尖角的皇冠
      const crownOffsetY = (decoration.offsetY || -48) * scale;

      return (
        <polygon
          points={`${centerX - 6},${centerY + crownOffsetY + 6} ${centerX},${centerY + crownOffsetY} ${centerX + 6},${centerY + crownOffsetY + 6} ${centerX + 4},${centerY + crownOffsetY + 4} ${centerX - 4},${centerY + crownOffsetY + 4}`}
          fill={color}
          stroke={color}
          strokeWidth={1}
        />
      );
    }

    case 'hoodie': {
      // 帽衫：帽兜造型
      const hoodieOffsetY = (decoration.offsetY || -38) * scale;

      return (
        <path
          d={`M ${centerX - 8} ${centerY + hoodieOffsetY + 2} Q ${centerX} ${centerY + hoodieOffsetY - 6} ${centerX + 8} ${centerY + hoodieOffsetY + 2}`}
          fill={color}
          stroke={color}
          strokeWidth={1}
        />
      );
    }

    case 'ninja': {
      // 忍者：面罩或头带
      const ninjaOffsetY = (decoration.offsetY || -40) * scale;

      if (decoration.position === 'face') {
        // 面罩：覆盖下半脸
        return (
          <rect x={centerX - 6} y={centerY + ninjaOffsetY} width={12} height={8} fill={color} />
        );
      } else {
        // 头带：横向绑带
        return (
          <rect x={centerX - 8} y={centerY + ninjaOffsetY - 2} width={16} height={3} fill={color} />
        );
      }
    }

    case 'rabbit_ear': {
      // 兔耳：两个长耳朵
      const earOffsetY = (decoration.offsetY || -48) * scale;
      const earAnim = Math.sin(animTime / 1500 * Math.PI * 2) * 1;

      return (
        <g>
          {/* 左耳 */}
          <ellipse
            cx={centerX - 5}
            cy={centerY + earOffsetY - 8}
            rx={3}
            ry={10}
            fill={color}
            transform={`rotate(${earAnim - 5}, ${centerX - 5}, ${centerY + earOffsetY - 8})`}
          />
          {/* 右耳 */}
          <ellipse
            cx={centerX + 5}
            cy={centerY + earOffsetY - 8}
            rx={3}
            ry={10}
            fill={color}
            transform={`rotate(${-earAnim + 5}, ${centerX + 5}, ${centerY + earOffsetY - 8})`}
          />
        </g>
      );
    }

    case 'wing': {
      // 翅膀：背后的翅膀
      const wingOffsetX = decoration.offsetX || -15;
      const wingOffsetY = (decoration.offsetY || -25) * scale;
      const wingAnim = Math.sin(animTime / 2500 * Math.PI * 2) * 2;

      return (
        <g transform={`translate(${centerX + wingOffsetX * scale}, ${centerY + wingOffsetY})`}>
          {/* 左翅膀 */}
          <path
            d={`M 0 0 Q -8 -6 -12 -12 Q -6 -8 0 0`}
            fill={color}
            stroke={color}
            strokeWidth={1}
            transform={`rotate(${wingAnim})`}
          />
          {/* 右翅膀 */}
          <path
            d={`M ${-wingOffsetX * 2 * scale} 0 Q ${-wingOffsetX * 2 * scale + 8} -6 ${-wingOffsetX * 2 * scale + 12} -12 Q ${-wingOffsetX * 2 * scale + 6} -8 ${-wingOffsetX * 2 * scale} 0`}
            fill={color}
            stroke={color}
            strokeWidth={1}
            transform={`translate(${wingOffsetX * 2 * scale}, 0) rotate(${-wingAnim})`}
          />
        </g>
      );
    }

    default:
      return null;
  }
}

/** 360°虚拟摇杆组件 */
function VirtualJoystick({ onMove, disabled }: { onMove: (angle: number, intensity: number) => void; disabled?: boolean }) {
  const baseRef = useRef<HTMLDivElement>(null);
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);
  const touchIdRef = useRef<number | null>(null);
  const RADIUS = 60;

  const handleStart = (clientX: number, clientY: number, touchId?: number) => {
    if (disabled) return;
    if (touchId !== undefined) touchIdRef.current = touchId;
    setActive(true);
    updateKnob(clientX, clientY);
  };

  const updateKnob = (clientX: number, clientY: number) => {
    const base = baseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;

    // 计算360°角度和强度
    const dist = Math.hypot(dx, dy);
    const intensity = Math.min(dist / RADIUS, 1); // 强度 0-1

    // 限制摇杆球在圆圈内
    if (dist > RADIUS) {
      dx = (dx / dist) * RADIUS;
      dy = (dy / dist) * RADIUS;
    }

    setKnobPos({ x: dx, y: dy });

    // 计算角度（0-360度，右为0，上为90）
    let angle = Math.atan2(-dy, dx) * 180 / Math.PI;
    if (angle < 0) angle += 360;

    // 发送角度和强度
    onMove(angle, intensity);
  };

  const handleEnd = () => {
    setActive(false);
    setKnobPos({ x: 0, y: 0 });
    onMove(0, 0); // 重置为静止状态
    touchIdRef.current = null;
  };

  useEffect(() => {
    const handleTouchMove = (e: TouchEvent) => {
      if (touchIdRef.current === null || disabled) return;
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i];
        if (t.identifier === touchIdRef.current) {
          updateKnob(t.clientX, t.clientY);
          e.preventDefault();
          break;
        }
      }
    };
    const handleTouchEnd = (e: TouchEvent) => {
      if (touchIdRef.current === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === touchIdRef.current) {
          handleEnd();
          break;
        }
      }
    };
    const handleMouseMove = (e: MouseEvent) => {
      if (!active || disabled) return;
      updateKnob(e.clientX, e.clientY);
    };
    const handleMouseUp = () => {
      if (active) handleEnd();
    };

    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd);
    window.addEventListener('touchcancel', handleTouchEnd);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [active, disabled, onMove]);

  return (
    <div
      ref={baseRef}
      className={`joystick-base pointer-events-auto relative w-32 h-32 rounded-full bg-ink-900/90 border-3 border-ink-600 ${active ? 'border-accent-cyan' : ''} transition-colors`}
      style={{ opacity: disabled ? 0.3 : 1 }}
      onTouchStart={(e) => {
        e.preventDefault();
        const t = e.changedTouches[0];
        handleStart(t.clientX, t.clientY, t.identifier);
      }}
      onMouseDown={(e) => handleStart(e.clientX, e.clientY)}
    >
      {/* 方向指示箭头 */}
      <div className="absolute inset-0 flex items-center justify-center text-ink-600 pointer-events-none">
        <svg className="w-20 h-20" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="50" cy="50" r="40" opacity="0.3" />
          <path d="M50 10 L50 30" opacity="0.5" />
          <path d="M90 50 L70 50" opacity="0.5" />
          <path d="M50 90 L50 70" opacity="0.5" />
          <path d="M10 50 L30 50" opacity="0.5" />
        </svg>
      </div>
      {/* 摇杆球 */}
      <div
        className="absolute top-1/2 left-1/2 w-16 h-16 rounded-full bg-accent-cyan/90 border-2 border-accent-cyan shadow-xl pointer-events-none transition-transform"
        style={{
          transform: `translate(calc(-50% + ${knobPos.x}px), calc(-50% + ${knobPos.y}px))`,
          transitionDuration: active ? '0ms' : '120ms',
        }}
      />
    </div>
  );
}
