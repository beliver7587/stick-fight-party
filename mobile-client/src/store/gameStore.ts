/**
 * 移动端状态管理
 */
import { create } from 'zustand';
import type { Room, PlayerColor, PlayerRank, GameState, Player } from '@shared/types';
import { network } from '../network/socket.ts';

export type Page = 'join' | 'lobby' | 'control' | 'over';

interface MobileStore {
  page: Page;
  connected: boolean;
  connecting: boolean;
  room: Room | null;
  myPlayerId: string | null;
  isHost: boolean; // 是否是房主玩家
  myNickname: string;
  error: string | null;
  gameState: GameState | null;
  rankings: PlayerRank[] | null;
  lastKillMsg: { killer: string; victim: string; weapon: string } | null;
  mySkinId: string; // 当前选择的皮肤ID

  setNickname: (n: string) => void;
  setPage: (p: Page) => void;
  setRoom: (r: Room | null) => void;
  setMyPlayerId: (id: string | null) => void;
  setIsHost: (h: boolean) => void;
  setError: (e: string | null) => void;
  setGameState: (s: GameState | null) => void;
  setRankings: (r: PlayerRank[] | null) => void;
  setLastKill: (k: any) => void;
  selectMySkin: (skinId: string) => void; // 选择皮肤

  connect: () => Promise<void>;
  joinRoom: (code: string, token?: string | null) => Promise<void>;
  leaveRoom: () => void;
  selectColor: (c: PlayerColor) => void;
  toggleReady: () => void;
  backToRoom: () => void;
}

export const useStore = create<MobileStore>((set, get) => ({
  page: 'join',
  connected: false,
  connecting: false,
  room: null,
  myPlayerId: null,
  isHost: false,
  myNickname: '玩家' + Math.floor(Math.random() * 1000),
  error: null,
  gameState: null,
  rankings: null,
  lastKillMsg: null,
  mySkinId: 'free_red', // 默认红色皮肤

  setNickname: (n) => set({ myNickname: n }),
  setPage: (p) => set({ page: p }),
  setRoom: (r) => set({ room: r }),
  setMyPlayerId: (id) => set({ myPlayerId: id }),
  setIsHost: (h) => set({ isHost: h }),
  setError: (e) => {
    set({ error: e });
    if (e) setTimeout(() => set({ error: null }), 3500);
  },
  setGameState: (s) => set({ gameState: s }),
  setRankings: (r) => set({ rankings: r }),
  setLastKill: (k) => set({ lastKillMsg: k }),
  selectMySkin: (skinId) => {
    set({ mySkinId: skinId });
    // 同步皮肤选择到服务端
    if (get().connected && get().room) {
      network.selectSkin(skinId);
    }
  },

  connect: async () => {
    if (get().connected || get().connecting) return;
    set({ connecting: true, error: null });
    try {
      await network.connect();
      set({ connected: true, connecting: false });
    } catch (e: any) {
      set({ connecting: false, error: '连接服务器失败' });
      throw e;
    }
  },

  joinRoom: async (code: string, token?: string | null) => {
    const { connected, myNickname } = get();
    if (!connected) {
      try { await get().connect(); } catch { return; }
    }
    network.joinRoom(code, myNickname, token ?? undefined);
  },

  leaveRoom: () => {
    network.leaveRoom();
    set({ room: null, myPlayerId: null, gameState: null, rankings: null, page: 'join' });
  },

  selectColor: (c) => { network.selectColor(c); },
  toggleReady: () => {
    const { room, myPlayerId } = get();
    if (!room || !myPlayerId) return;
    const me = room.players.find((p: Player) => p.id === myPlayerId);
    network.setReady(!me?.ready);
  },

  backToRoom: () => {
    set({ rankings: null, gameState: null, page: 'lobby' });
  },
}));
