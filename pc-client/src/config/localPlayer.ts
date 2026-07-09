/**
 * 本地玩家（电脑玩家）配置常量
 * 用于键盘操控、颜色分配、默认参数
 */

import type { PlayerColor } from '@shared/types';
import { PLAYER_COLORS } from '@shared/types';

// ===== 键盘按键配置 =====
export const LOCAL_PLAYER_KEYS = {
  MOVE_LEFT: 'a',     // A键 - 向左移动
  MOVE_RIGHT: 'd',    // D键 - 向右移动
  JUMP_1: 'w',        // W键 - 跳跃
  JUMP_2: ' ',        // 空格键 - 跳跃（备用）
  ATTACK: 'j',        // J键 - 攻击
  DROP_1: 's',        // S键 - 下跳（向下穿越平台）
  DROP_2: 'ArrowDown', // 向下键 - 下跳（备用）
} as const;

// ===== 需要屏蔽的浏览器默认行为按键 =====
export const BLOCKED_KEYS = [
  ' ',        // 空格 - 防止翻页
  'F5',       // F5 - 防止刷新
  'ArrowUp',  // 方向键 - 防止页面滚动
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
] as const;

// ===== 颜色优先级（自动选未占用颜色） =====
// 优先顺序：白 → 蓝 → 绿 → 黄 → 橙 → 红 → 紫 → 青
export const LOCAL_PLAYER_COLOR_PRIORITY: PlayerColor[] = [
  '#FFFFFF', // 白（最高优先）
  '#3A86FF', // 蓝
  '#3DDC84', // 绿
  '#FFD23F', // 黄
  '#FF9F1C', // 橙
  '#FF4D4D', // 红
  '#9B5DE5', // 紫
  '#00C2CB', // 青（最低优先）
] as const;

// ===== 默认配置 =====
export const LOCAL_PLAYER_DEFAULTS = {
  NICKNAME: '电脑玩家',      // 默认昵称
  ID_PREFIX: 'local_pc_',    // 本地玩家ID前缀
  MARKER: 'PC',              // 玩家标识（用于UI显示）
  AUTO_READY: true,          // 加入后自动准备
} as const;

// ===== 辅助函数：选择未占用颜色 =====
export function pickAvailableColor(usedColors: PlayerColor[]): PlayerColor {
  for (const color of LOCAL_PLAYER_COLOR_PRIORITY) {
    if (!usedColors.includes(color)) {
      return color;
    }
  }
  // 所有优先颜色都被占用，返回备选颜色（随机选择未占用的颜色）
  const remaining = PLAYER_COLORS.filter(c => !usedColors.includes(c));
  if (remaining.length > 0) {
    return remaining[Math.floor(Math.random() * remaining.length)];
  }
  // 极端情况：所有颜色都被占用，返回默认白色
  return '#FFFFFF';
}

// ===== 辅助函数：生成本地玩家ID =====
export function generateLocalPlayerId(): string {
  return LOCAL_PLAYER_DEFAULTS.ID_PREFIX + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
}