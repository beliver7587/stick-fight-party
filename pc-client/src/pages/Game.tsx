import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../store/gameStore.ts';
import { network } from '../network/socket.ts';
import { GameEngine } from '../game/GameEngine.ts';
import { GameRenderer } from '../game/Renderer.ts';
import type { GameState, PlayerRank, ServerToClientMessage, PlayerState, PlayerInput, PlayerColor } from '@shared/types';
import { GAME_CONFIG, WEAPON_CONFIGS } from '@shared/types';
import { LOCAL_PLAYER_KEYS, BLOCKED_KEYS, LOCAL_PLAYER_DEFAULTS } from '../config/localPlayer.ts';
import { WEAPON_ATTACK_CONFIGS, RELOAD_CONFIG } from '@shared/weapon-attack-config';

export default function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const rendererRef = useRef<GameRenderer | null>(null);
  const [hudState, setHudState] = useState<{
    time: number;
    rankings: { id: string; nickname: string; color: string; kills: number }[];
    myWeapon: string;
    myAmmo: number;
    myKills: number;
    killFeed: { killer: string; victim: string; weapon: string; color: string; t: number }[];
    fps: number; // 性能监控
    // ===== 新增：射击系统UI字段 =====
    myAmmoInMagazine: number; // 弹匣弹药
    myTotalAmmo: number; // 储备弹药
    myIsReloading: boolean; // 是否正在换弹
    myReloadProgress: number; // 换弹进度（0-1）
    myIsEmptyMag: boolean; // 是否为空仓
  }>({
    time: GAME_CONFIG.matchDuration,
    rankings: [],
    myWeapon: 'fist',
    myAmmo: -1,
    myKills: 0,
    killFeed: [],
    fps: 0,
    // ===== 新增：射击系统UI字段初始化 =====
    myAmmoInMagazine: -1,
    myTotalAmmo: -1,
    myIsReloading: false,
    myReloadProgress: 0,
    myIsEmptyMag: false,
  });
  const [paused, setPaused] = useState(false);
  const [rankings, setRankings] = useState<PlayerRank[] | null>(null);
  const [gameStarted, setGameStarted] = useState(false); // 追踪游戏是否已开始
  const rankingsRef = useRef<PlayerRank[] | null>(null);
  const { room, myPlayerId, backToRoom, restartGame, mapSeed, localPlayerId, localPlayerNickname, localPlayerColor, localPlayerSkinId, isLocalPlayerJoined } = useGameStore();
  const killFeedRef = useRef<{ killer: string; victim: string; weapon: string; color: string; t: number }[]>([]);
  const killCountsRef = useRef<Map<string, number>>(new Map());

  const roomCode = room?.roomCode; // 只依赖房间号（不变），避免room数据更新触发重新初始化

  // 初始化引擎与渲染器
  useEffect(() => {
    if (!canvasRef.current || !room) return;
    let destroyed = false;
    let raf = 0;
    let lastSync = 0;
    let lastHudUpdate = 0;

    const canvas = canvasRef.current;
    const renderer = new GameRenderer();
    rendererRef.current = renderer;
    
    // 启动游戏引擎的函数
    const startEngine = (mapSeed: number, playerIds: string[]) => {
      if (engineRef.current || destroyed) return;
      console.log('[Game] Starting game engine:', { seed: mapSeed, players: playerIds.length });
      setGameStarted(true);

      // 构建 player meta（包含手机玩家 + 本地玩家）
      const playerMeta = new Map<string, { nickname: string; color: PlayerColor; skinId: string }>();
      for (const p of room.players) {
        playerMeta.set(p.id, { nickname: p.nickname, color: p.color, skinId: p.skinId || 'free_red' });
      }

      // ===== 新增：如果本地玩家已加入，添加到 meta =====
      const finalPlayerIds = [...playerIds];
      if (isLocalPlayerJoined && localPlayerId) {
        playerMeta.set(localPlayerId, { nickname: localPlayerNickname, color: localPlayerColor, skinId: localPlayerSkinId || 'free_red' });
        finalPlayerIds.push(localPlayerId);
        console.log('[Game] 本地玩家加入游戏:', localPlayerId);
      }

      const engine = new GameEngine(mapSeed, finalPlayerIds, playerMeta, {
        onKill: (killerId, victimId, weapon) => {
          const killer = killerId ? room.players.find((p) => p.id === killerId) : null;
          const victim = room.players.find((p) => p.id === victimId);
          if (!victim) return;
          if (killerId) {
            killCountsRef.current.set(killerId, (killCountsRef.current.get(killerId) ?? 0) + 1);
          }
          killFeedRef.current.unshift({
            killer: killer?.nickname ?? '系统',
            victim: victim.nickname,
            weapon: WEAPON_CONFIGS[weapon as keyof typeof WEAPON_CONFIGS]?.name ?? weapon,
            color: killer?.color ?? '#888',
            t: Date.now(),
          });
          if (killerId === myPlayerId) {
            renderer.setShake(6);
          } else if (victimId === myPlayerId) {
            renderer.setShake(12);
          }
          // 清理旧 feed
          killFeedRef.current = killFeedRef.current.slice(0, 4);
        },
        onGameOver: (ranks) => {
          rankingsRef.current = ranks;
          setRankings(ranks);
        },
      });
      engineRef.current = engine;

      // 注册玩家输入监听
      const unsubInput = network.onPlayerInput((playerId, input) => {
        engine.setInput(playerId, input);
      });

      // 主循环（性能优化：降低渲染频率）
      let lastRender = 0;
      let frameCount = 0;
      let lastFpsTime = Date.now();
      let currentFps = 0;
      
      const loop = () => {
        if (destroyed) return;
        const now = Date.now();
        
        // FPS 计算（每秒更新一次）
        frameCount++;
        if (now - lastFpsTime >= 1000) {
          currentFps = frameCount;
          frameCount = 0;
          lastFpsTime = now;
        }
        
        // 游戏引擎物理步进
        if (!engine.isEnded()) {
          engine.step(now);
        }
        
        // 渲染（30fps，性能优化）
        if (now - lastRender >= 1000 / GAME_CONFIG.renderRate) {
          lastRender = now;
          const state = engine.getState();
          renderer.render(state, myPlayerId ?? undefined);
        }
        
        const state = engine.getState();
        
        // 状态广播（15Hz，性能优化）
        if (now - lastSync >= 1000 / GAME_CONFIG.stateSyncRate) {
          lastSync = now;
          network.broadcastState({ type: 'game_state', state });
        }
        
        // HUD更新（10Hz）
        if (now - lastHudUpdate >= 100) {
          lastHudUpdate = now;
          updateHud(state, currentFps);
        }
        
        raf = requestAnimationFrame(loop);
      };
      loop();

      // 保存清理函数
      (startEngine as any)._cleanup = () => {
        unsubInput();
        cancelAnimationFrame(raf);
      };
    };

    const init = async () => {
      try {
        await renderer.init(canvas, () => {
          console.log('[Game] Renderer ready');
        });
        console.log('[Game] Canvas initialized');
      } catch (error) {
        console.error('[Game] Renderer initialization failed:', error);
        return;
      }
      
      // 检查：如果有mapSeed（从game_started事件保存的），立即启动引擎
      // 这样即使room.phase还没更新为playing，也能立即启动游戏
      const currentMapSeed = mapSeed; // 从store中读取（App.tsx保存的）
      if (currentMapSeed !== null && currentMapSeed !== undefined && !engineRef.current && !destroyed) {
        console.log('[Game] MapSeed found in store, starting engine:', currentMapSeed);
        const playerIds = room.players.filter(p => p.online).map(p => p.id);
        if (playerIds.length >= 2) {
          startEngine(currentMapSeed, playerIds);
        } else {
          console.warn('[Game] Not enough players to start engine');
        }
      } else if (!currentMapSeed) {
        console.log('[Game] No mapSeed yet, waiting for game_started event');
      }

      // 监听游戏事件
      const unsub = network.onServerMessage(async (msg: ServerToClientMessage) => {
        // 1. 游戏开始事件
        if (msg.type === 'game_started' && !engineRef.current && !destroyed) {
          console.log('[Game] Game started event received');
          startEngine(msg.mapSeed, msg.playerIds);
        }

        // 2. 房间更新事件（处理游戏进行中玩家加入/离线）
        if (msg.type === 'room_update' && engineRef.current && !destroyed) {
          const updatedRoom = msg.room;
          if (updatedRoom.phase === 'playing') {
            const enginePlayerIds = Array.from(engineRef.current.getPlayers().keys());
            const roomPlayerIds = updatedRoom.players.filter(p => p.online).map(p => p.id);

            // 处理新玩家加入
            for (const playerId of roomPlayerIds) {
              if (!enginePlayerIds.includes(playerId)) {
                const player = updatedRoom.players.find(p => p.id === playerId);
                if (player && player.online) {
                  console.log(`[Game] 新玩家中途加入: ${playerId} (${player.nickname}), skinId: ${player.skinId}`);
                  engineRef.current.addPlayer(playerId, player.nickname, player.color, player.skinId || 'free_red');
                }
              }
            }

            // 处理玩家离线（移除不在在线列表中的玩家）
            for (const enginePlayerId of enginePlayerIds) {
              if (!roomPlayerIds.includes(enginePlayerId)) {
                console.log(`[Game] 玩家离线移除: ${enginePlayerId}`);
                engineRef.current.removePlayer(enginePlayerId);
              }
            }
          }
        }
      });
      
      (init as any)._unsub = unsub;
      (init as any)._startEngine = startEngine;
    };
    init();

    return () => {
      destroyed = true;
      (init as any)._startEngine?._cleanup?.();
      (init as any)._unsub?.();
      cancelAnimationFrame(raf);
      // 安全销毁渲染器（PixiJS v8 bug workaround）
      try {
        renderer.destroy();
      } catch (e) {
        console.warn('[Game] Renderer destroy error:', e);
      }
      engineRef.current = null;
      rendererRef.current = null;
    };
  }, [roomCode]); // 只依赖房间号，避免room数据更新触发重新初始化

  // ===== 新增：本地玩家键盘监听 =====
  useEffect(() => {
    if (!isLocalPlayerJoined || !localPlayerId) return;

    // 键盘状态追踪
    const keysPressed = new Set<string>();
    let lastInput: PlayerInput = { moveX: 0, jump: false, attack: false, drop: false };
    let inputInterval: number | null = null;

    // 处理键盘按下
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();

      // 屏蔽浏览器默认行为（空格翻页、F5刷新等）
      // 使用类型断言解决TypeScript类型推断问题
      if ((BLOCKED_KEYS as readonly string[]).includes(key) || (BLOCKED_KEYS as readonly string[]).includes(e.key)) {
        e.preventDefault();
      }

      // 记录按键状态
      keysPressed.add(key);

      // ===== 新增：R键换弹处理 =====
      if (key === RELOAD_CONFIG.reloadKey) {
        if (engineRef.current) {
          engineRef.current.reloadWeaponById(localPlayerId);
          console.log('[键盘监听] R键换弹触发');
        }
        return; // 换弹不影响其他输入
      }

      // 计算移动输入
      const moveX =
        (keysPressed.has(LOCAL_PLAYER_KEYS.MOVE_LEFT) ? -1 : 0) +
        (keysPressed.has(LOCAL_PLAYER_KEYS.MOVE_RIGHT) ? 1 : 0);

      // 计算跳跃和攻击（边沿触发）
      const jump = (key === LOCAL_PLAYER_KEYS.JUMP_1 || key === LOCAL_PLAYER_KEYS.JUMP_2) && !lastInput.jump;
      const attack = key === LOCAL_PLAYER_KEYS.ATTACK && !lastInput.attack;

      // 计算下跳（边沿触发）：S键 或 向下键
      const drop = (key === LOCAL_PLAYER_KEYS.DROP_1 || key === LOCAL_PLAYER_KEYS.DROP_2) && !lastInput.drop;

      // 更新输入
      lastInput = { moveX, jump, attack, drop };

      // 立即传入引擎（零延迟）
      if (engineRef.current) {
        engineRef.current.setInput(localPlayerId, lastInput);
      }
    };

    // 处理键盘释放
    const handleKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      keysPressed.delete(key);

      // 重新计算移动输入
      const moveX =
        (keysPressed.has(LOCAL_PLAYER_KEYS.MOVE_LEFT) ? -1 : 0) +
        (keysPressed.has(LOCAL_PLAYER_KEYS.MOVE_RIGHT) ? 1 : 0);

      // 更新输入（跳跃、攻击、下跳保持上一帧状态）
      lastInput = { moveX, jump: lastInput.jump, attack: lastInput.attack, drop: lastInput.drop };

      // 传入引擎
      if (engineRef.current) {
        engineRef.current.setInput(localPlayerId, lastInput);
      }
    };

    // 定时清除跳跃、攻击、下跳状态（边沿触发只生效一次）
    inputInterval = window.setInterval(() => {
      lastInput = { moveX: lastInput.moveX, jump: false, attack: false, drop: false };
      if (engineRef.current) {
        engineRef.current.setInput(localPlayerId, lastInput);
      }
    }, 50); // 50ms 清除状态

    // 注册监听
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    console.log('[键盘监听] 本地玩家键盘监听已启动:', localPlayerId);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      if (inputInterval) clearInterval(inputInterval);
      console.log('[键盘监听] 本地玩家键盘监听已停止');
    };
  }, [isLocalPlayerJoined, localPlayerId]);

  const updateHud = (state: GameState, fps: number = 0) => {
    const myId = myPlayerId;
    const me = state.players.find((p: PlayerState) => p.id === myId);
    const rankings = state.players
      .map((p: PlayerState) => {
        return {
          id: p.id,
          nickname: p.nickname,
          color: p.color,
          kills: killCountsRef.current.get(p.id) ?? 0,
        };
      })
      .sort((a, b) => b.kills - a.kills);

    // ===== 新增：计算换弹进度 =====
    let reloadProgress = 0;
    if (me?.isReloading && me.reloadStartTime && me.weapon) {
      const attackConfig = WEAPON_ATTACK_CONFIGS[me.weapon];
      if (attackConfig) {
        const reloadTime = me.isEmptyMag ? (attackConfig.emptyReloadTime || attackConfig.reloadTime) : attackConfig.reloadTime;
        const elapsed = Date.now() - me.reloadStartTime;
        reloadProgress = Math.min(1, elapsed / reloadTime);
      }
    }

    setHudState((prev) => ({
      ...prev,
      time: state.time,
      rankings,
      myWeapon: me?.weapon ?? 'fist',
      myAmmo: me?.weaponAmmo ?? -1,
      myKills: rankings.find((r: { id: string; kills: number }) => r.id === myId)?.kills ?? 0,
      killFeed: [...killFeedRef.current],
      fps, // 性能监控
      // ===== 新增：射击系统UI字段 =====
      myAmmoInMagazine: me?.ammoInMagazine ?? -1,
      myTotalAmmo: me?.totalAmmo ?? -1,
      myIsReloading: me?.isReloading ?? false,
      myReloadProgress: reloadProgress,
      myIsEmptyMag: me?.isEmptyMag ?? false,
    }));
  };

  // 暂停
  const togglePause = () => {
    const next = !paused;
    setPaused(next);
    engineRef.current?.setPaused(next);
    network.pauseGame(next);
  };

  // 结算弹窗
  if (rankings) {
    return <GameOverModal rankings={rankings} onRestart={restartGame} onBack={backToRoom} />;
  }

  const mins = Math.floor(hudState.time / 60000);
  const secs = Math.floor((hudState.time % 60000) / 1000);
  const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;
  const isLowTime = hudState.time < 60000;

  return (
    <div className="w-full h-full relative">
      <canvas ref={canvasRef} className="w-full h-full block" />
      
      {/* 等待游戏开始提示 */}
      {!gameStarted && (
        <div className="absolute inset-0 flex items-center justify-center bg-ink-950/40">
          <div className="text-center">
            <div className="font-display text-3xl text-accent-yellow text-glow animate-pulse">
              等待游戏开始...
            </div>
            <p className="text-ink-600 text-sm mt-2">渲染器已初始化，等待房主开局</p>
          </div>
        </div>
      )}

      {/* 顶部 HUD */}
      <div className="absolute top-0 left-0 right-0 p-4 flex items-start justify-between pointer-events-none">
        {/* 房间号 + 倒计时 + FPS */}
        <div className="flex flex-col gap-2">
          {/* 房间号 */}
          <div className="bg-ink-900/50 backdrop-blur-sm border border-ink-700/50 rounded-lg px-3 py-1 text-xs">
            <span className="text-ink-600">房间: </span>
            <span className="font-bold text-white">{room?.roomCode}</span>
          </div>
          <div className="bg-ink-900/70 backdrop-blur-md border border-ink-700 rounded-xl px-5 py-2.5">
            <div className={`font-display text-3xl tracking-wider ${isLowTime ? 'text-accent-red animate-pulse' : 'text-accent-yellow'}`}>
              {timeStr}
            </div>
          </div>
          {/* FPS 显示（性能监控） */}
          <div className="bg-ink-900/50 backdrop-blur-sm border border-ink-700/50 rounded-lg px-3 py-1 text-xs">
            <span className="text-ink-600">FPS: </span>
            <span className={`font-bold ${hudState.fps >= 25 ? 'text-accent-green' : hudState.fps >= 15 ? 'text-accent-yellow' : 'text-accent-red'}`}>
              {hudState.fps}
            </span>
            <span className="text-ink-600 ml-2">| 渲染: {GAME_CONFIG.renderRate}Hz</span>
          </div>
        </div>

        {/* 排行榜 */}
        <div className="bg-ink-900/70 backdrop-blur-md border border-ink-700 rounded-xl px-3 py-2 min-w-[180px]">
          <div className="text-xs text-ink-600 mb-1 tracking-wider">击杀榜</div>
          <div className="space-y-0.5">
            {hudState.rankings.slice(0, 5).map((r, i) => (
              <div key={r.id} className="flex items-center gap-2 text-sm">
                <span className="text-ink-600 w-3">{i + 1}</span>
                <span className="w-3 h-3 rounded-full" style={{ background: r.color }} />
                <span className="text-white flex-1 truncate text-xs">{r.nickname}</span>
                <span className="text-accent-yellow font-bold">{r.kills}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 暂停按钮 */}
        <button
          onClick={togglePause}
          className="pointer-events-auto bg-ink-900/70 backdrop-blur-md border border-ink-700 hover:border-accent-yellow rounded-xl px-4 py-2.5 text-white transition-colors"
        >
          {paused ? '▶ 继续' : '❚❚ 暂停'}
        </button>
      </div>

      {/* 击杀提示 */}
      <div className="absolute top-24 right-4 space-y-1 pointer-events-none">
        {hudState.killFeed.map((k, i) => {
          const age = Date.now() - k.t;
          if (age > 4000) return null;
          return (
            <div
              key={i}
              className="bg-ink-900/60 backdrop-blur-sm border border-ink-700/50 rounded px-3 py-1 text-xs"
              style={{ opacity: Math.max(0, 1 - age / 4000) }}
            >
              <span style={{ color: k.color }}>{k.killer}</span>
              <span className="text-ink-600 mx-1">击杀</span>
              <span className="text-white">{k.victim}</span>
              <span className="text-ink-600 ml-1">[{k.weapon}]</span>
            </div>
          );
        })}
      </div>

      {/* 底部：我的武器 */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-ink-900/70 backdrop-blur-md border border-ink-700 rounded-xl px-5 py-2 flex items-center gap-3">
        <span className="text-xs text-ink-600">当前武器</span>
        <span className="font-display text-xl text-accent-yellow">
          {WEAPON_CONFIGS[hudState.myWeapon as keyof typeof WEAPON_CONFIGS]?.name ?? '拳头'}
        </span>
        {/* ===== 新增：弹匣/总弹药数显示 ===== */}
        {hudState.myAmmoInMagazine !== undefined && hudState.myAmmoInMagazine >= 0 && (
          <div className="flex items-center gap-2">
            {/* 弹匣弹药 */}
            <span className={`text-sm font-bold ${hudState.myIsEmptyMag ? 'text-accent-red animate-pulse' : 'text-accent-green'}`}>
              {hudState.myAmmoInMagazine}
            </span>
            <span className="text-xs text-ink-600">/</span>
            {/* 总储备弹药 */}
            <span className="text-sm text-ink-400">
              {hudState.myTotalAmmo !== undefined && hudState.myTotalAmmo >= 0 ? hudState.myTotalAmmo : '∞'}
            </span>
            {/* 弹匣图标 */}
            <span className="text-xs text-ink-600">弹匣</span>
          </div>
        )}
        {/* 兼容旧系统：无限弹药 */}
        {hudState.myAmmo === -1 && hudState.myAmmoInMagazine === undefined && (
          <span className="text-xs text-accent-green">∞</span>
        )}
        {/* ===== 新增：换弹进度条 ===== */}
        {hudState.myIsReloading && (
          <div className="absolute top-0 left-0 right-0 h-1 bg-ink-800 rounded-t-xl overflow-hidden">
            <div
              className="h-full bg-accent-yellow transition-all duration-100"
              style={{ width: `${hudState.myReloadProgress * 100}%` }}
            />
          </div>
        )}
        {/* ===== 新增：换弹文字提示 ===== */}
        {hudState.myIsReloading && (
          <span className="text-xs text-accent-yellow animate-pulse ml-2">
            换弹中... ({Math.round(hudState.myReloadProgress * 100)}%)
          </span>
        )}
        {/* ===== 新增：空仓提示 ===== */}
        {hudState.myIsEmptyMag && !hudState.myIsReloading && (
          <span className="text-xs text-accent-red animate-pulse ml-2">
            [空仓] 按R换弹
          </span>
        )}
      </div>

      {/* 暂停遮罩 */}
      {paused && (
        <div className="absolute inset-0 bg-ink-950/60 backdrop-blur-sm flex items-center justify-center">
          <div className="text-center">
            <h2 className="font-display text-5xl text-accent-yellow text-glow mb-4">已暂停</h2>
            <p className="text-ink-600 mb-6">点击右上角继续</p>
            <button
              onClick={backToRoom}
              className="px-6 py-3 bg-ink-700 hover:bg-ink-600 text-white rounded-lg transition-colors"
            >
              返回房间
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function GameOverModal({
  rankings,
  onRestart,
  onBack,
}: {
  rankings: PlayerRank[];
  onRestart: () => void;
  onBack: () => void;
}) {
  return (
    <div className="w-full h-full bg-ink-950/90 backdrop-blur-md flex items-center justify-center p-6">
      <div className="bg-ink-800 border border-ink-700 rounded-2xl p-8 max-w-md w-full">
        <h2 className="font-display text-4xl text-center text-accent-yellow text-glow mb-1">游戏结束</h2>
        <p className="text-center text-ink-600 text-sm mb-6 tracking-widest">FINAL STANDINGS</p>

        <div className="space-y-2 mb-6">
          {rankings.map((r) => (
            <div
              key={r.playerId}
              className={`flex items-center gap-3 px-4 py-3 rounded-lg ${
                r.rank === 1 ? 'bg-accent-yellow/10 border border-accent-yellow/30' : 'bg-ink-900/50 border border-ink-700/50'
              }`}
            >
              <div className={`font-display text-2xl w-8 ${r.rank === 1 ? 'text-accent-yellow' : 'text-ink-600'}`}>
                {r.rank}
              </div>
              <div className="w-4 h-4 rounded-full" style={{ background: r.color }} />
              <div className="flex-1">
                <div className="text-white">{r.nickname}</div>
                {r.isMVP && <div className="text-xs text-accent-yellow">★ MVP</div>}
                {/* ===== 伤害统计（新增） ===== */}
                <div className="text-xs text-ink-600 mt-1">
                  造成伤害: {r.damageDealt ?? 0} | 受到伤害: {r.damageReceived ?? 0}
                </div>
              </div>
              <div className="text-right">
                <div className="font-display text-2xl text-accent-yellow">{r.kills}</div>
                <div className="text-xs text-ink-600">击杀</div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex gap-3">
          <button
            onClick={onBack}
            className="flex-1 py-3 rounded-lg bg-ink-700 hover:bg-ink-600 text-white transition-colors"
          >
            返回房间
          </button>
          <button
            onClick={onRestart}
            className="flex-1 py-3 rounded-lg bg-accent-yellow text-ink-950 hover:scale-[1.02] transition-transform font-medium"
          >
            再来一局
          </button>
        </div>
      </div>
    </div>
  );
}
