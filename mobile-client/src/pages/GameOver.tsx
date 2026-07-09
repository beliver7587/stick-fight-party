import { useStore } from '../store/gameStore.ts';

export default function GameOver() {
  const { rankings, backToRoom } = useStore();

  return (
    <div className="w-full h-full flex flex-col items-center justify-center px-6 safe-top safe-bottom">
      <h2 className="font-display text-4xl text-accent-yellow text-glow mb-1">游戏结束</h2>
      <p className="text-ink-600 text-xs tracking-widest mb-6">FINAL STANDINGS</p>

      <div className="w-full max-w-sm space-y-2 mb-6">
        {rankings?.map((r) => (
          <div
            key={r.playerId}
            className={`flex items-center gap-3 px-4 py-2.5 rounded-lg ${
              r.rank === 1 ? 'bg-accent-yellow/10 border border-accent-yellow/30' : 'bg-ink-800/50 border border-ink-700/50'
            }`}
          >
            <div className={`font-display text-xl w-6 ${r.rank === 1 ? 'text-accent-yellow' : 'text-ink-600'}`}>
              {r.rank}
            </div>
            <div className="w-4 h-4 rounded-full" style={{ background: r.color }} />
            <div className="flex-1 truncate">
              <span className="text-sm text-white">{r.nickname}</span>
              {r.isMVP && <span className="text-xs text-accent-yellow ml-1">★MVP</span>}
            </div>
            <div className="font-display text-xl text-accent-yellow">{r.kills}</div>
          </div>
        ))}
      </div>

      <button
        onClick={backToRoom}
        className="w-full max-w-sm py-3.5 rounded-xl bg-accent-yellow text-ink-950 font-medium active:scale-95 transition-transform"
      >
        返回房间
      </button>
    </div>
  );
}
