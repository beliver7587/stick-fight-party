import { useEffect, useState } from 'react';
import { useGameStore } from './store/gameStore.ts';
import { network } from './network/socket.ts';
import { GameEngine } from './game/GameEngine.ts';
import Lobby from './pages/Lobby.tsx';
import Room from './pages/Room.tsx';
import Game from './pages/Game.tsx';
import ErrorToast from './components/ErrorToast.tsx';

export default function App() {
  const { page, connect } = useGameStore();
  const [loadingStatus, setLoadingStatus] = useState('正在初始化...');
  const [browserError, setBrowserError] = useState<string | null>(null);

  // 浏览器兼容性检测
  useEffect(() => {
    // 检测 WebGL
    const testCanvas = document.createElement('canvas');
    let webglSupported = false;
    try {
      const gl = testCanvas.getContext('webgl') || testCanvas.getContext('experimental-webgl');
      webglSupported = !!gl;
    } catch (e) {
      webglSupported = false;
    }

    // 检测 WebSocket
    const wsSupported = 'WebSocket' in window || 'MozWebSocket' in window;

    if (!webglSupported) {
      setBrowserError('浏览器不支持 WebGL，请使用 Chrome、Edge 或 Firefox 最新版本');
      return;
    }
    if (!wsSupported) {
      setBrowserError('浏览器不支持 WebSocket，请使用现代浏览器');
      return;
    }

    setLoadingStatus('浏览器兼容性检测通过 ✓');
  }, []);

  // 启动时连接服务器，并注册全局消息路由
  useEffect(() => {
    if (browserError) return; // 如果浏览器不兼容，不继续初始化

    let mounted = true;
    setLoadingStatus('正在连接服务器...');

    const unsub = network.onServerMessage((msg) => {
      const s = useGameStore.getState();
      switch (msg.type) {
        case 'room_created':
          // PC端创建房间，保存 hostToken 用于生成二维码
          s.setHostToken(msg.hostToken);
          s.setRoom(null);
          s.goTo('room');
          break;
        case 'join_success':
          // ===== 检查：是否是PC端本地玩家加入 =====
          if (!msg.isHost && s.room) {
            // PC端房主发送join_room后收到join_success（本地玩家加入）
            // 从room.players中找到刚加入的玩家信息
            const newPlayer = msg.room.players.find(p => p.id === msg.playerId);
            if (newPlayer) {
              // 保存本地玩家信息到gameStore
              s.setLocalPlayerId(msg.playerId);
              s.setLocalPlayerNickname(newPlayer.nickname);
              s.setLocalPlayerColor(newPlayer.color);
              s.setIsLocalPlayerJoined(true);
              console.log(`[App] 本地玩家加入成功: ${msg.playerId}, 颜色: ${newPlayer.color}`);
            }
          } else {
            // 手机玩家加入（原有逻辑）
            s.setMyPlayerId(msg.playerId);
          }
          s.setRoom(msg.room);
          if (s.page !== 'game') s.goTo('room');
          break;
        case 'join_failed':
          s.setError(msg.reason);
          break;
        case 'room_update':
          s.setRoom(msg.room);
          // 房间阶段切换到游戏
          if (msg.room.phase === 'playing' && s.page !== 'game') {
            s.goTo('game');
          } else if (msg.room.phase === 'waiting' && s.page === 'game') {
            s.goTo('room');
          }
          break;
        case 'game_started':
          s.setMapSeed(msg.mapSeed); // 保存服务器发送的地图种子
          s.goTo('game');
          break;
        case 'game_over':
          s.setRankings(msg.rankings);
          break;
        case 'game_paused':
          s.setPaused(msg.paused);
          break;
        case 'host_disconnected':
          // ===== PC端房主离线：房间销毁（合理的行为） =====
          s.setError('PC端已断开，房间已解散');
          s.setRoom(null);
          s.setMyPlayerId(null);
          s.goTo('lobby');
          break;
        case 'error':
          s.setError(msg.message);
          break;
      }
    });

    // 自动连接
    connect()
      .then(() => {
        if (mounted) setLoadingStatus('连接成功 ✓');
      })
      .catch((err) => {
        if (mounted) setLoadingStatus('连接失败：' + (err.message || '网络错误'));
      });

    return () => {
      mounted = false;
      unsub();
    };
    void mounted;
  }, [browserError, connect]);

  // 浏览器不兼容提示
  if (browserError) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-ink-950">
        <div className="text-center max-w-md">
          <div className="font-display text-4xl text-accent-red mb-4">浏览器不兼容</div>
          <div className="text-white mb-6">{browserError}</div>
          <div className="text-ink-600 text-sm">
            推荐浏览器：Chrome 90+、Edge 90+、Firefox 90+
          </div>
        </div>
      </div>
    );
  }

  // 加载中提示
  if (page === 'lobby' && loadingStatus.includes('正在')) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-ink-950">
        <div className="text-center">
          <div className="animate-spin w-12 h-12 border-4 border-accent-cyan border-t-transparent rounded-full mb-4" />
          <div className="font-display text-xl text-white">{loadingStatus}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-ink-950 bg-grid bg-noise overflow-hidden">
      {page === 'lobby' && <Lobby />}
      {page === 'room' && <Room />}
      {page === 'game' && <Game />}
      <ErrorToast />
    </div>
  );
}
