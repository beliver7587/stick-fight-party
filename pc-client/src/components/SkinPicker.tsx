/**
 * 皮肤选择器组件
 * 功能：
 * 1. 展示火柴人站立预览（SVG绘制）
 * 2. 分区显示：基础颜色（免费）和特效皮肤（付费）
 * 3. 待机动画（呼吸起伏、手脚微晃）
 * 4. 选中状态高亮、付费锁定样式
 */
import { useState, useEffect, useRef } from 'react';
import { FREE_SKINS, PAID_SKINS, type SkinConfig } from '@shared/skin-config';
import { STICKMAN_CONFIG } from '@shared/stickman-config';

interface SkinPickerProps {
  selectedSkinId: string;
  onSelectSkin: (skinId: string) => void;
}

export default function SkinPicker({ selectedSkinId, onSelectSkin }: SkinPickerProps) {
  const [hoveredSkinId, setHoveredSkinId] = useState<string | null>(null);
  const [showLockTooltip, setShowLockTooltip] = useState<string | null>(null);
  const animationRef = useRef<number>(0);
  const [animTime, setAnimTime] = useState(0);

  // 待机动画：呼吸起伏 + 手脚微晃
  useEffect(() => {
    const animate = () => {
      setAnimTime(Date.now());
      animationRef.current = requestAnimationFrame(animate);
    };
    animationRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationRef.current);
  }, []);

  const handleClickSkin = (skin: SkinConfig) => {
    // 所有皮肤暂时免费使用，直接选中
    onSelectSkin(skin.skinId);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* 基础颜色区 */}
      <div>
        <h3 className="font-display text-xl tracking-wide mb-3 text-white">基础颜色</h3>
        <div className="grid grid-cols-4 gap-3">
          {FREE_SKINS.map(skin => (
            <SkinCell
              key={skin.skinId}
              skin={skin}
              isSelected={selectedSkinId === skin.skinId}
              isHovered={hoveredSkinId === skin.skinId}
              animTime={animTime}
              onMouseEnter={() => setHoveredSkinId(skin.skinId)}
              onMouseLeave={() => setHoveredSkinId(null)}
              onClick={() => handleClickSkin(skin)}
            />
          ))}
        </div>
      </div>

      {/* 特效皮肤区 */}
      <div>
        <h3 className="font-display text-xl tracking-wide mb-3 text-white">特效皮肤</h3>
        <div className="grid grid-cols-3 gap-3">
          {PAID_SKINS.map(skin => (
            <SkinCell
              key={skin.skinId}
              skin={skin}
              isSelected={selectedSkinId === skin.skinId}
              isHovered={hoveredSkinId === skin.skinId}
              animTime={animTime}
              isLocked={false} // 暂时不显示锁定
              showLockTooltip={false}
              onMouseEnter={() => setHoveredSkinId(skin.skinId)}
              onMouseLeave={() => setHoveredSkinId(null)}
              onClick={() => handleClickSkin(skin)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

interface SkinCellProps {
  skin: SkinConfig;
  isSelected: boolean;
  isHovered: boolean;
  animTime: number;
  isLocked?: boolean;
  showLockTooltip?: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onClick: () => void;
}

function SkinCell({
  skin,
  isSelected,
  isHovered,
  animTime,
  isLocked = false,
  showLockTooltip = false,
  onMouseEnter,
  onMouseLeave,
  onClick,
}: SkinCellProps) {
  // 计算选中/悬停的发光颜色
  const glowColor = isSelected
    ? `#${skin.baseColor.toString(16).padStart(6, '0')}`
    : isHovered && !isLocked
      ? `#${skin.baseColor.toString(16).padStart(6, '0')}`
      : undefined;

  return (
    <div
      className={`relative bg-[#1a1a24] rounded-lg overflow-hidden transition-all ${
        isSelected ? 'border-2 border-white' : 'border border-ink-700'
      } ${isLocked ? 'opacity-0.5' : 'hover:border-white/50'} ${
        glowColor ? `shadow-[0_0_12px_${glowColor}]` : ''
      }`}
      style={{ width: '80px', height: '100px' }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onClick={onClick}
    >
      {/* SVG 火柴人预览 */}
      <div className="flex items-center justify-center h-full p-2">
        <StickmanPreviewSVG
          skin={skin}
          animTime={animTime}
          isLocked={isLocked}
        />
      </div>

      {/* 皮肤名称 */}
      <div className="absolute bottom-1 left-1 right-1 text-xs text-center text-white truncate">
        {skin.name}
      </div>

      {/* 付费锁定图标 */}
      {isLocked && (
        <div className="absolute top-2 right-2">
          <LockIcon />
        </div>
      )}

      {/* 锁定提示 tooltip */}
      {showLockTooltip && (
        <div className="absolute -top-12 left-1/2 transform -translate-x-1/2 bg-ink-900 border border-accent-red px-2 py-1 rounded text-xs text-accent-red whitespace-nowrap z-10">
          该皮肤为付费专属，解锁后可使用
        </div>
      )}
    </div>
  );
}

function LockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-accent-red">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" fill="none" stroke="currentColor" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" fill="none" stroke="currentColor" />
    </svg>
  );
}

interface StickmanPreviewSVGProps {
  skin: SkinConfig;
  animTime: number;
  isLocked?: boolean;
}

function StickmanPreviewSVG({ skin, animTime, isLocked }: StickmanPreviewSVGProps) {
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
  const opacity = isLocked ? 0.5 : 1;

  // 头部中心 Y 坐标（头顶在 -46px，所以中心在 -38px）
  const headCenterY = centerY - 38 * (height / 46) * 0.7;

  // 躯干起点 Y 坐标（躯干顶部在 -32px）
  const bodyTopY = centerY - 32 * (height / 46) * 0.7;

  // 髋关节 Y 坐标（距离脚底 10px）
  const hipY = centerY - 10 * (height / 46) * 0.7;

  // 脚底 Y 坐标（原点在 0）
  const footY = centerY;

  // 缩放比例（适配预览画布）
  const scale = 0.7;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ opacity }}
    >
      {/* 火柴人身体 */}
      <g transform={`translate(${centerX}, ${centerY}) scale(${scale}, ${scale * breathScale})`}>
        {/* 头部 */}
        <circle
          cx={0}
          cy={-38}
          r={HEAD_RADIUS}
          fill={color}
          stroke={color}
        />

        {/* 躯干 */}
        <line
          x1={0}
          y1={-32}
          x2={0}
          y2={-10}
          stroke={color}
          strokeWidth={2.5}
          strokeLinecap="round"
        />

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
          isLocked={isLocked}
        />
      ))}
    </svg>
  );
}

interface DecorationSVGProps {
  decoration: typeof FREE_SKINS[0]['decorations'][0];
  centerX: number;
  centerY: number;
  scale: number;
  animTime: number;
  isLocked?: boolean;
}

function DecorationSVG({
  decoration,
  centerX,
  centerY,
  scale,
  animTime,
  isLocked,
}: DecorationSVGProps) {
  const color = `#${decoration.color.toString(16).padStart(6, '0')}`;
  const opacity = isLocked ? 0.5 : 1;
  const offsetY = decoration.offsetY ?? 0;

  // 根据配件类型绘制不同的装饰（与游戏内渲染一致）
  switch (decoration.type) {
    case 'horn': {
      // 恶魔角（两个明显的弯角三角形）
      const animOffset = Math.sin(animTime / 800 * Math.PI * 2) * 0.5;
      const baseY = offsetY * scale;

      return (
        <g opacity={opacity} transform={`translate(${centerX}, ${centerY + baseY})`}>
          {/* 左角 */}
          <polygon
            points={`-5,${animOffset} -9,${-8 * scale + animOffset} -2,${-6 * scale + animOffset}`}
            fill={color}
            stroke={color}
            strokeWidth={1}
          />
          {/* 右角 */}
          <polygon
            points={`5,${animOffset} 9,${-8 * scale + animOffset} 2,${-6 * scale + animOffset}`}
            fill={color}
            stroke={color}
            strokeWidth={1}
          />
        </g>
      );
    }

    case 'halo': {
      // 天使光环（更大的椭圆光环）
      const animOffset = Math.sin(animTime / 1000 * Math.PI * 2) * 1;
      const baseY = offsetY * scale;

      return (
        <g opacity={opacity}>
          {/* 主光环 */}
          <ellipse
            cx={centerX}
            cy={centerY + baseY + animOffset}
            rx={14 * scale}
            ry={5 * scale}
            fill="none"
            stroke={color}
            strokeWidth={2}
          />
          {/* 光晕 */}
          <ellipse
            cx={centerX}
            cy={centerY + baseY + animOffset}
            rx={16 * scale}
            ry={6 * scale}
            fill="none"
            stroke={color}
            strokeWidth={1}
            opacity={0.5}
          />
        </g>
      );
    }

    case 'crown': {
      // 皇冠（三尖皇冠）
      const animOffset = Math.sin(animTime / 1200 * Math.PI * 2) * 0.3;
      const baseY = offsetY * scale;

      return (
        <polygon
          points={`${centerX - 10 * scale},${centerY + baseY + animOffset} ${centerX - 7 * scale},${centerY + baseY - 5 * scale + animOffset} ${centerX - 4 * scale},${centerY + baseY - 2 * scale + animOffset} ${centerX},${centerY + baseY - 8 * scale + animOffset} ${centerX + 4 * scale},${centerY + baseY - 2 * scale + animOffset} ${centerX + 7 * scale},${centerY + baseY - 5 * scale + animOffset} ${centerX + 10 * scale},${centerY + baseY + animOffset}`}
          fill={color}
          stroke={color}
          strokeWidth={1}
          opacity={opacity}
        />
      );
    }

    case 'hoodie': {
      // 帽衫（帽兜造型）
      const animOffset = Math.sin(animTime / 1500 * Math.PI * 2) * 0.2;
      const baseY = offsetY * scale;

      return (
        <path
          d={`M ${centerX - 10 * scale} ${centerY + baseY + 2 * scale + animOffset} Q ${centerX - 8 * scale} ${centerY + baseY - 4 * scale + animOffset} ${centerX - 4 * scale} ${centerY + baseY - 8 * scale + animOffset} Q ${centerX} ${centerY + baseY - 10 * scale + animOffset} ${centerX + 4 * scale} ${centerY + baseY - 8 * scale + animOffset} Q ${centerX + 8 * scale} ${centerY + baseY - 4 * scale + animOffset} ${centerX + 10 * scale} ${centerY + baseY + 2 * scale + animOffset} Z`}
          fill={color}
          stroke={color}
          strokeWidth={1}
          opacity={opacity}
        />
      );
    }

    case 'ninja': {
      // 忍者面罩（覆盖下半脸的矩形）
      const baseY = offsetY * scale;

      return (
        <rect
          x={centerX - 7 * scale}
          y={centerY + baseY - 2 * scale}
          width={14 * scale}
          height={6 * scale}
          fill={color}
          stroke={color}
          strokeWidth={1}
          opacity={opacity}
        />
      );
    }

    case 'headband': {
      // 忍者头带（横线+飘带尾巴）
      const animOffset = Math.sin(animTime / 900 * Math.PI * 2) * 2;
      const baseY = offsetY * scale;

      return (
        <g opacity={opacity}>
          {/* 主带子 */}
          <rect
            x={centerX - 9 * scale}
            y={centerY + baseY - 1.5 * scale}
            width={18 * scale}
            height={3 * scale}
            fill={color}
          />
          {/* 飘带尾巴 */}
          <path
            d={`M ${centerX + 9 * scale} ${centerY + baseY} Q ${centerX + 12 * scale} ${centerY + baseY - 2 * scale + animOffset} ${centerX + 14 * scale} ${centerY + baseY + 3 * scale + animOffset}`}
            fill="none"
            stroke={color}
            strokeWidth={2}
          />
          <path
            d={`M ${centerX + 9 * scale} ${centerY + baseY} Q ${centerX + 12 * scale} ${centerY + baseY + 2 * scale - animOffset} ${centerX + 14 * scale} ${centerY + baseY - 3 * scale - animOffset}`}
            fill="none"
            stroke={color}
            strokeWidth={2}
          />
        </g>
      );
    }

    case 'rabbit_ear': {
      // 兔耳（两个长椭圆耳朵）
      const animOffset = Math.sin(animTime / 1100 * Math.PI * 2) * 1;
      const baseY = offsetY * scale;

      return (
        <g opacity={opacity}>
          {/* 左耳 */}
          <ellipse
            cx={centerX - 5 * scale}
            cy={centerY + baseY - 10 * scale + animOffset}
            rx={3 * scale}
            ry={10 * scale}
            fill={color}
            stroke={color}
            strokeWidth={1}
          />
          {/* 右耳 */}
          <ellipse
            cx={centerX + 5 * scale}
            cy={centerY + baseY - 10 * scale - animOffset}
            rx={3 * scale}
            ry={10 * scale}
            fill={color}
            stroke={color}
            strokeWidth={1}
          />
          {/* 内耳粉色 */}
          <ellipse
            cx={centerX - 5 * scale}
            cy={centerY + baseY - 8 * scale + animOffset}
            rx={2 * scale}
            ry={6 * scale}
            fill="#FFCCCC"
            opacity={0.7}
          />
          <ellipse
            cx={centerX + 5 * scale}
            cy={centerY + baseY - 8 * scale - animOffset}
            rx={2 * scale}
            ry={6 * scale}
            fill="#FFCCCC"
            opacity={0.7}
          />
        </g>
      );
    }

    case 'wing': {
      // 翅膀（更大的羽毛状翅膀）
      const animOffset = Math.sin(animTime / 600 * Math.PI * 2) * 2;
      const baseY = offsetY * scale;

      return (
        <g opacity={opacity}>
          {/* 左翅膀 */}
          <path
            d={`M ${centerX - 3 * scale} ${centerY + baseY} Q ${centerX - 12 * scale} ${centerY + baseY - 10 * scale + animOffset} ${centerX - 18 * scale} ${centerY + baseY - 8 * scale + animOffset} Q ${centerX - 20 * scale} ${centerY + baseY + animOffset} ${centerX - 18 * scale} ${centerY + baseY + 5 * scale + animOffset} Q ${centerX - 12 * scale} ${centerY + baseY + 3 * scale + animOffset} ${centerX - 3 * scale} ${centerY + baseY + 2 * scale} Z`}
            fill={color}
            fillOpacity={0.85}
            stroke={color}
            strokeWidth={1}
          />
          {/* 右翅膀 */}
          <path
            d={`M ${centerX + 3 * scale} ${centerY + baseY} Q ${centerX + 12 * scale} ${centerY + baseY - 10 * scale - animOffset} ${centerX + 18 * scale} ${centerY + baseY - 8 * scale - animOffset} Q ${centerX + 20 * scale} ${centerY + baseY - animOffset} ${centerX + 18 * scale} ${centerY + baseY + 5 * scale - animOffset} Q ${centerX + 12 * scale} ${centerY + baseY + 3 * scale - animOffset} ${centerX + 3 * scale} ${centerY + baseY + 2 * scale} Z`}
            fill={color}
            fillOpacity={0.85}
            stroke={color}
            strokeWidth={1}
          />
        </g>
      );
    }

    default:
      return null;
  }
}