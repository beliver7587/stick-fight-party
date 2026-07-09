import { useState, useEffect } from 'react';
import { useStore } from '../store/gameStore.ts';

export default function Join() {
  const { myNickname, setNickname, joinRoom, connected, connecting, connect } = useStore();
  const [code, setCode] = useState('');
  const [token, setToken] = useState<string | null>(null); // 房主凭证
  const [autoJoinTried, setAutoJoinTried] = useState(false);

  // 解析 URL 中的 room 和 token 参数（扫码进入）
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room');
    const hostToken = params.get('token');
    if (room && /^\d{6}$/.test(room)) {
      setCode(room);
      if (hostToken) setToken(hostToken);
      setAutoJoinTried(true);
    }
  }, []);

  // 自动连接 + 自动加入
  useEffect(() => {
    if (!autoJoinTried) return;
    if (!connected) {
      connect().catch(() => {});
    } else if (code) {
      joinRoom(code, token);
    }
  }, [autoJoinTried, connected, code, token]);

  const handleJoin = () => {
    if (code.length !== 6) return;
    joinRoom(code, token);
  };

  return (
    <div className="w-full h-full flex flex-col items-center justify-center px-6 safe-top safe-bottom">
      <div className="text-center mb-8">
        <h1 className="font-display text-4xl tracking-wider">
          <span className="text-accent-yellow">火柴人</span>派对乱斗
        </h1>
        <p className="text-ink-600 text-xs mt-1 tracking-[0.2em]">MOBILE CONTROLLER</p>
      </div>

      <div className="w-full max-w-sm space-y-5">
        {/* 昵称 */}
        <div>
          <label className="block text-xs text-ink-600 mb-1.5 tracking-wider">你的昵称</label>
          <input
            type="text"
            value={myNickname}
            onChange={(e) => setNickname(e.target.value.slice(0, 12))}
            maxLength={12}
            className="w-full bg-ink-800 border border-ink-700 focus:border-accent-yellow rounded-xl px-4 py-3 text-white outline-none"
            placeholder="输入昵称"
          />
        </div>

        {/* 房间号 */}
        <div>
          <label className="block text-xs text-ink-600 mb-1.5 tracking-wider">房间号（6位数字）</label>
          <input
            type="tel"
            inputMode="numeric"
            pattern="[0-9]*"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="w-full bg-ink-800 border border-ink-700 focus:border-accent-yellow rounded-xl px-4 py-3 text-white outline-none font-display text-3xl tracking-[0.5em] text-center"
            placeholder="••••••"
          />
        </div>

        {/* 加入按钮 */}
        <button
          disabled={code.length !== 6 || !myNickname || connecting}
          onClick={handleJoin}
          className={`w-full py-4 rounded-xl font-display text-xl tracking-widest transition-all ${
            code.length === 6 && myNickname
              ? 'bg-accent-yellow text-ink-950 active:scale-95'
              : 'bg-ink-800 text-ink-600'
          }`}
        >
          {connecting ? '连接中...' : '加入房间'}
        </button>

        {/* 状态 */}
        <div className="flex items-center justify-center gap-2 text-xs">
          <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-accent-green' : 'bg-accent-red'}`} />
          <span className="text-ink-600">{connected ? '已连接服务器' : connecting ? '连接中...' : '未连接'}</span>
        </div>
      </div>

      <div className="absolute bottom-4 text-xs text-ink-600/60">
        扫描 PC 端二维码可直接加入
      </div>
    </div>
  );
}
