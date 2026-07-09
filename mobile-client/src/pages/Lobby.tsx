import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store/gameStore.ts';
import { PLAYER_COLORS, type PlayerColor, type Player } from '@shared/types';
import { network } from '../network/socket.ts';
import { FREE_SKINS, PAID_SKINS, type SkinConfig, SKIN_ID_MAP } from '@shared/skin-config';
import { STICKMAN_CONFIG } from '@shared/stickman-config';

export default function Lobby() {
  const { room, myPlayerId, leaveRoom, selectColor, toggleReady, error, myNickname, setNickname, mySkinId, selectMySkin } = useStore();

  // 待机动画时间
  const [animTime, setAnimTime] = useState(0);
  const animationRef = useRef<number>(0);

  if (!room || !myPlayerId) {
    return <div className="w-full h-full flex items-center justify-center text-ink-600">加载中...</div>;
  }

  const me = room.players.find((p: Player) => p.id === myPlayerId);
  if (!me) return null;
  const usedColors = new Set(room.players.filter((p: Player) => p.id !== myPlayerId).map((p: Player) => p.color));
  const onlinePlayers = room.players.filter((p: Player) => p.online);

  // 待机动画：呼吸起伏 + 手脚微晃
  useEffect(() => {
    const animate = () => {
      setAnimTime(Date.now());
      animationRef.current = requestAnimationFrame(animate);
    };
    animationRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationRef.current);
  }, []);

  return (
    <div className="w-full h-full flex flex-col px-5 py-6 safe-top safe-bottom overflow-y-auto">
      {/* 顶部 */}
      <div className="flex items-center justify-between mb-4">
        <button onClick={leaveRoom} className="text-ink-600 text-sm">← 退出</button>
        <div className="text-xs text-ink-600">房间号</div>
      </div>
      <div className="text-center mb-5">
        <div className="font-display text-4xl tracking-[0.3em] text-accent-yellow text-glow">
          {room.roomCode}
        </div>
        <div className="text-xs text-ink-600 mt-1">{onlinePlayers.length}/{room.maxPlayers} 玩家在线</div>
      </div>

      {/* 昵称编辑 */}
      <div className="mb-5">
        <label className="block text-xs text-ink-600 mb-1.5 tracking-wider">你的昵称</label>
        <input
          type="text"
          value={myNickname}
          onChange={(e) => {
            const newNick = e.target.value.slice(0, 12);
            setNickname(newNick);
            if (newNick && !me.ready) {
              network.setNickname(newNick);
            }
          }}
          maxLength={12}
          disabled={me.ready}
          className="w-full bg-ink-800 border border-ink-700 focus:border-accent-yellow rounded-xl px-4 py-2.5 text-white outline-none text-sm"
          placeholder="输入昵称"
        />
        {me.ready && <p className="text-xs text-ink-600 mt-1">准备后无法修改昵称</p>}
      </div>

      {/* 玩家列表 */}
      <div className="bg-ink-800/60 border border-ink-700 rounded-xl p-3 mb-5">
        <div className="space-y-1.5">
          {onlinePlayers.map((p: Player) => {
            const playerSkin = SKIN_ID_MAP[p.skinId ?? 'free_red']; // 使用空值合并运算符处理undefined
            return (
              <div key={p.id} className="flex items-center gap-2.5 text-sm">
                <div className="w-5 h-5 rounded-full border border-white/20" style={{ background: `#${playerSkin.baseColor.toString(16).padStart(6, '0')}` }} />
                <span className={`flex-1 truncate ${p.id === myPlayerId ? 'text-accent-cyan' : 'text-white'}`}>
                  {p.nickname}{p.id === myPlayerId ? '（你）' : ''}
                </span>
                {p.isHost && <span className="text-xs text-accent-yellow">★</span>}
                <span className={`text-xs ${p.ready ? 'text-accent-green' : 'text-ink-600'}`}>
                  {p.ready ? '✓' : '·'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 皮肤选择 */}
      <div className="mb-5">
        {/* 基础颜色区 */}
        <div className="text-xs text-ink-600 mb-2 tracking-wider">基础颜色</div>
        <div className="grid grid-cols-4 gap-3 mb-4">
          {FREE_SKINS.map(skin => (
            <SkinCell
              key={skin.skinId}
              skin={skin}
              isSelected={mySkinId === skin.skinId}
              animTime={animTime}
              onClick={() => {
                selectMySkin(skin.skinId);
                // 如果是基础颜色皮肤，同步颜色到服务端
                if (skin.skinId.startsWith('free_')) {
                  const colorHex = `#${skin.baseColor.toString(16).padStart(6, '0')}`;
                  selectColor(colorHex as PlayerColor);
                }
              }}
            />
          ))}
        </div>

        {/* 特效皮肤区 */}
        <div className="text-xs text-ink-600 mb-2 tracking-wider">特效皮肤</div>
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

      {/* 准备按钮 */}
      <button
        onClick={toggleReady}
        disabled={!me.color}
        className={`w-full py-4 rounded-xl font-display text-xl tracking-widest transition-all mt-auto ${
          me.ready
            ? 'bg-ink-700 text-white active:scale-95'
            : 'bg-accent-green text-ink-950 active:scale-95'
        }`}
      >
        {me.ready ? '取消准备' : '准 备'}
      </button>

      {error && (
        <div className="text-center text-xs text-accent-red mt-2">{error}</div>
      )}

      <div className="text-center text-xs text-ink-600 mt-3">
        {me.ready ? '等待房主开局...' : '选好昵称和皮肤后点击准备'}
      </div>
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