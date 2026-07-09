/**
 * 全局状态管理（Zustand）
 * 管理 PC 端页面路由、房间数据、连接状态、错误提示
 */
import { create } from 'zustand';
import type { Room, PlayerRank, PlayerColor, Player } from '@shared/types';
import { network } from '../network/socket.ts';
import { generateLocalPlayerId, pickAvailableColor, LOCAL_PLAYER_DEFAULTS } from '../config/localPlayer.ts';

export type Page = 'lobby' | 'room' | 'game';

interface GameStore {
  page: Page;
  connected: boolean;
  connecting: boolean;
  room: Room | null;
  myPlayerId: string | null;
  hostToken: string | null; // 房主凭证，用于生成二维码
  myNickname: string;
  error: string | null;
  rankings: PlayerRank[] | null;
  paused: boolean;
  mapSeed: number | null; // 游戏地图种子（服务器发送）

  // ===== 新增：本地玩家状态 =====
  localPlayerId: string | null;           // 本地玩家ID（用于键盘操控）
  localPlayerNickname: string;            // 本地玩家昵称
  localPlayerColor: PlayerColor;          // 本地玩家颜色
  isLocalPlayerJoined: boolean;           // 本地玩家是否已加入
  localPlayerSkinId: string;              // 本地玩家皮肤ID

  setNickname: (n: string) => void;
  goTo: (p: Page) => void;
  setRoom: (r: Room | null) => void;
  setMyPlayerId: (id: string | null) => void;
  setHostToken: (t: string | null) => void;
  setError: (e: string | null) => void;
  setRankings: (r: PlayerRank[] | null) => void;
  setPaused: (p: boolean) => void;
  setConnected: (c: boolean) => void;
  setMapSeed: (s: number | null) => void;
  // 新增：本地玩家setter
  setLocalPlayerId: (id: string | null) => void;
  setLocalPlayerNickname: (nickname: string) => void;
  setLocalPlayerColor: (color: PlayerColor) => void;
  setIsLocalPlayerJoined: (joined: boolean) => void;
  selectLocalPlayerSkin: (skinId: string) => void;

  connect: () => Promise<void>;
  createRoom: () => Promise<void>;
  leaveRoom: () => void;
  selectColor: (c: PlayerColor) => void;
  toggleReady: () => void;
  startGame: () => void;
  kickPlayer: (playerId: string) => void;
  backToRoom: () => void;
  restartGame: () => void;

  // ===== 新增：本地玩家管理方法 =====
  joinLocalPlayer: () => void;            // 一键加入本地玩家
  leaveLocalPlayer: () => void;           // 移除本地玩家
}

export const useGameStore = create<GameStore>((set, get) => ({
  page: 'lobby',
  connected: false,
  connecting: false,
  room: null,
  myPlayerId: null,
  hostToken: null,
  myNickname: '房主' + Math.floor(Math.random() * 1000),
  error: null,
  rankings: null,
  paused: false,
  mapSeed: null,

  // ===== 新增：本地玩家初始状态 =====
  localPlayerId: null,
  localPlayerNickname: LOCAL_PLAYER_DEFAULTS.NICKNAME,
  localPlayerColor: '#FFFFFF',
  isLocalPlayerJoined: false,
  localPlayerSkinId: 'free_red', // 默认红色皮肤

  setNickname: (n) => set({ myNickname: n }),
  goTo: (p) => set({ page: p }),
  setRoom: (r) => set({ room: r }),
  setMyPlayerId: (id) => set({ myPlayerId: id }),
  setHostToken: (t) => set({ hostToken: t }),
  setError: (e) => {
    set({ error: e });
    if (e) setTimeout(() => set({ error: null }), 3500);
  },
  setRankings: (r) => set({ rankings: r }),
  setPaused: (p) => set({ paused: p }),
  setConnected: (c) => set({ connected: c }),
  setMapSeed: (s) => set({ mapSeed: s }),
  // 新增：本地玩家setter
  setLocalPlayerId: (id) => set({ localPlayerId: id }),
  setLocalPlayerNickname: (nickname) => set({ localPlayerNickname: nickname }),
  setLocalPlayerColor: (color) => set({ localPlayerColor: color }),
  setIsLocalPlayerJoined: (joined) => set({ isLocalPlayerJoined: joined }),
  selectLocalPlayerSkin: (skinId) => {
    set({ localPlayerSkinId: skinId });
    network.selectSkin(skinId); // 发送皮肤选择消息到服务端
  },

  connect: async () => {
    if (get().connected || get().connecting) return;
    set({ connecting: true, error: null });
    try {
      await network.connect();
      set({ connected: true, connecting: false });
    } catch (e: any) {
      set({ connecting: false, error: '服务器连接失败：' + (e?.message ?? '未知错误') });
      throw e;
    }
  },

  createRoom: async () => {
    const { connected } = get();
    if (!connected) {
      try {
        await get().connect();
      } catch {
        return;
      }
    }
    network.createRoom(10); // 不传递 nickname，PC端不是玩家
  },

  leaveRoom: () => {
    network.leaveRoom();
    // ===== 新增：退出房间时清除本地玩家状态 =====
    set({
      room: null,
      myPlayerId: null,
      rankings: null,
      page: 'lobby',
      localPlayerId: null,
      localPlayerNickname: LOCAL_PLAYER_DEFAULTS.NICKNAME,
      localPlayerColor: '#FFFFFF',
      isLocalPlayerJoined: false,
      localPlayerSkinId: 'free_red',
    });
  },

  selectColor: (c) => {
    network.selectColor(c);
  },

  toggleReady: () => {
    const { room, myPlayerId } = get();
    if (!room || !myPlayerId) return;
    const me = room.players.find((p: Player) => p.id === myPlayerId);
    network.setReady(!me?.ready);
  },

  startGame: () => {
    network.startGame();
  },

  kickPlayer: (playerId: string) => {
    network.kickPlayer(playerId);
  },

  backToRoom: () => {
    network.backToRoom();
    set({ rankings: null, page: 'room' });
  },

  restartGame: () => {
    network.restartGame();
    set({ rankings: null, page: 'room' });
  },

  // ===== 新增：本地玩家管理方法 =====
  joinLocalPlayer: () => {
    const { room, isLocalPlayerJoined } = get();
    if (isLocalPlayerJoined || !room) return;

    // 检查房间是否满员
    const onlinePlayers = room.players.filter((p: Player) => p.online);
    if (onlinePlayers.length >= room.maxPlayers) {
      set({ error: '房间已满，无法加入' });
      return;
    }

    // 检查游戏是否进行中
    if (room.phase === 'playing') {
      set({ error: '游戏进行中，无法加入' });
      return;
    }

    // 通过WebSocket正式加入房间（服务器端会感知）
    network.joinRoom(room.roomCode, LOCAL_PLAYER_DEFAULTS.NICKNAME);
  },

  leaveLocalPlayer: () => {
    const { localPlayerId, isLocalPlayerJoined } = get();
    if (!isLocalPlayerJoined || !localPlayerId) return;

    // 通过WebSocket正式退出房间（服务器端会感知）
    // 注意：使用本地玩家的playerId发送leave消息
    // 由于PC端房主的socket绑定不包含playerId，需要特殊处理
    network.send({ type: 'local_player_leave', playerId: localPlayerId });

    // 清除本地玩家状态
    set({
      localPlayerId: null,
      localPlayerNickname: LOCAL_PLAYER_DEFAULTS.NICKNAME,
      localPlayerColor: '#FFFFFF',
      isLocalPlayerJoined: false,
      localPlayerSkinId: 'free_red',
    });

    console.log('[本地玩家] 已退出');
  },
}));
