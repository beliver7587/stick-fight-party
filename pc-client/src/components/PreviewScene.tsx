/**
 * 房间预览场景 - 轻量级试玩
 * 玩家可在房间阶段用手机控制角色验证操作
 */
import { useEffect, useRef } from 'react';
import { useGameStore } from '../store/gameStore.ts';
import { network } from '../network/socket.ts';
import type { PlayerInput, PlayerColor, Player } from '@shared/types';

interface PreviewPlayer {
  id: string;
  nickname: string;
  color: PlayerColor;
  x: number;
  y: number;
  vx: number;
  vy: number;
  onGround: boolean;
  facing: 1 | -1;
  jumpsLeft: number;
}

const W = 800;
const H = 400;
const GROUND_Y = 340;
const GRAVITY = 0.8;
const MOVE = 4;
const JUMP = 13;

export default function PreviewScene() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const room = useGameStore((s) => s.room);
  const playersRef = useRef<Map<string, PreviewPlayer>>(new Map());
  const inputsRef = useRef<Map<string, PlayerInput>>(new Map());

  // 同步房间玩家到预览
  useEffect(() => {
    if (!room) return;
    const map = playersRef.current;
    // 添加新玩家
    for (const p of room.players) {
      if (!p.online) continue;
      if (!map.has(p.id)) {
        map.set(p.id, {
          id: p.id,
          nickname: p.nickname,
          color: p.color,
          x: 100 + Math.random() * (W - 200),
          y: GROUND_Y - 50,
          vx: 0,
          vy: 0,
          onGround: false,
          facing: 1,
          jumpsLeft: 2,
        });
      } else {
        const existing = map.get(p.id)!;
        existing.nickname = p.nickname;
        existing.color = p.color;
      }
    }
    // 移除离线玩家
    for (const [id] of map) {
      if (!room.players.find((p: Player) => p.id === id && p.online)) {
        map.delete(id);
        inputsRef.current.delete(id);
      }
    }
  }, [room]);

  // 监听玩家输入
  useEffect(() => {
    const unsub = network.onPlayerInput((playerId, input) => {
      inputsRef.current.set(playerId, input);
    });
    return unsub;
  }, []);

  // 渲染循环
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    let raf = 0;

    const loop = () => {
      // 物理 + 输入
      const players = Array.from(playersRef.current.values());
      for (const p of players) {
        const input = inputsRef.current.get(p.id);
        if (input) {
          if (input.moveX !== 0) {
            p.vx = input.moveX * MOVE;
            p.facing = input.moveX > 0 ? 1 : -1;
          } else {
            p.vx *= 0.6;
          }
          if (input.jump && p.jumpsLeft > 0) {
            p.vy = -JUMP;
            p.jumpsLeft--;
          }
          // 消费边沿
          input.jump = false;
        } else {
          p.vx *= 0.6;
        }
        p.vy += GRAVITY;
        p.x += p.vx;
        p.y += p.vy;
        // 边界
        if (p.x < 20) p.x = 20;
        if (p.x > W - 20) p.x = W - 20;
        // 地面
        if (p.y + 46 >= GROUND_Y) {
          p.y = GROUND_Y - 46;
          p.vy = 0;
          p.onGround = true;
          p.jumpsLeft = 2;
        } else {
          p.onGround = false;
        }
      }

      // 绘制
      ctx.fillStyle = '#0f0f14';
      ctx.fillRect(0, 0, W, H);
      // 网格
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 1;
      for (let x = 0; x < W; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let y = 0; y < H; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      // 地面
      ctx.fillStyle = '#2a2530';
      ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
      ctx.fillStyle = '#8a4a3a';
      ctx.fillRect(0, GROUND_Y, W, 4);

      // 平台
      ctx.fillStyle = '#2a2530';
      ctx.fillRect(150, 250, 120, 12);
      ctx.fillRect(530, 250, 120, 12);
      ctx.fillRect(340, 180, 120, 12);

      // 玩家
      for (const p of players) {
        drawStickman(ctx, p);
      }

      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={W}
      height={H}
      className="w-full h-full"
      style={{ imageRendering: 'auto' }}
    />
  );
}

function drawStickman(ctx: CanvasRenderingContext2D, p: PreviewPlayer) {
  const x = p.x;
  const y = p.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(p.facing, 1);
  ctx.strokeStyle = p.color;
  ctx.fillStyle = p.color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  // 头
  ctx.beginPath();
  ctx.arc(0, -40, 8, 0, Math.PI * 2);
  ctx.fill();
  // 身体
  ctx.beginPath();
  ctx.moveTo(0, -32);
  ctx.lineTo(0, -10);
  ctx.stroke();
  // 手臂
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(10, -22);
  ctx.stroke();
  // 腿
  const legPhase = Math.abs(p.vx) > 0.5 ? Math.sin(Date.now() / 80) * 6 : 0;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(-5 + legPhase, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(5 - legPhase, 0);
  ctx.stroke();
  ctx.restore();

  // 昵称
  ctx.fillStyle = '#ffffff';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 3;
  ctx.strokeText(p.nickname, x, y - 52);
  ctx.fillText(p.nickname, x, y - 52);
}
