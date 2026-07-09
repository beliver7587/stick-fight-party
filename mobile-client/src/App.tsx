import { useEffect } from 'react';
import { useStore } from './store/gameStore.ts';
import { network } from './network/socket.ts';
import Join from './pages/Join.tsx';
import Lobby from './pages/Lobby.tsx';
import Control from './pages/Control.tsx';
import GameOver from './pages/GameOver.tsx';
import ErrorToast from './components/ErrorToast.tsx';

export default function App() {
  const { page, connect } = useStore();

  useEffect(() => {
    const unsub = network.onMessage((msg) => {
      const s = useStore.getState();
      switch (msg.type) {
        case 'join_success':
          s.setMyPlayerId(msg.playerId);
          s.setRoom(msg.room);
          s.setIsHost(msg.isHost);
          s.setPage('lobby');
          break;
        case 'join_failed':
          s.setError(msg.reason);
          break;
        case 'room_update':
          s.setRoom(msg.room);
          if (msg.room.phase === 'playing' && s.page !== 'control' && s.page !== 'over') {
            s.setPage('control');
          } else if (msg.room.phase === 'waiting' && (s.page === 'control' || s.page === 'over')) {
            s.setPage('lobby');
          }
          break;
        case 'game_started':
          s.setPage('control');
          break;
        case 'game_state':
          s.setGameState(msg.state);
          break;
        case 'kill_event':
          {
            const room = s.room;
            const killer = msg.killerId ? room?.players.find((p) => p.id === msg.killerId) : null;
            const victim = room?.players.find((p) => p.id === msg.victimId);
            s.setLastKill({
              killer: killer?.nickname ?? '系统',
              victim: victim?.nickname ?? '玩家',
              weapon: msg.weapon,
            });
            if (msg.victimId === s.myPlayerId) {
              // 自己死亡：短暂震动
              if (navigator.vibrate) navigator.vibrate(80);
            }
            setTimeout(() => s.setLastKill(null), 2500);
          }
          break;
        case 'game_over':
          s.setRankings(msg.rankings);
          s.setPage('over');
          break;
        case 'game_paused':
          // 通过 gameState.paused 体现
          break;
        case 'host_disconnected':
          s.setError('房主已断开，房间解散');
          s.setRoom(null);
          s.setMyPlayerId(null);
          s.setPage('join');
          break;
        case 'error':
          s.setError(msg.message);
          break;
      }
    });
    connect().catch(() => {});
    return unsub;
  }, []);

  return (
    <div className="w-full h-full bg-ink-950 relative overflow-hidden">
      {page === 'join' && <Join />}
      {page === 'lobby' && <Lobby />}
      {page === 'control' && <Control />}
      {page === 'over' && <GameOver />}
      <ErrorToast />
    </div>
  );
}
