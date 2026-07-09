import { useGameStore } from '../store/gameStore.ts';

export default function Lobby() {
  const { myNickname, setNickname, createRoom, connected, connecting } = useGameStore();

  return (
    <div className="w-full h-full flex flex-col items-center justify-center px-6">
      {/* 标题 */}
      <div className="text-center mb-12">
        <h1 className="font-display text-7xl md:text-8xl tracking-wider leading-none">
          <span className="text-accent-yellow text-glow">火柴人</span>
          <span className="text-white">派对乱斗</span>
        </h1>
        <p className="text-ink-600 mt-3 text-lg tracking-[0.3em] uppercase">STICK FIGHT PARTY</p>
        <div className="mt-4 flex items-center justify-center gap-2">
          <span className={`h-2 w-2 rounded-full ${connected ? 'bg-accent-green animate-pulse-glow' : 'bg-accent-red'}`} />
          <span className="text-sm text-ink-600">
            {connecting ? '连接中...' : connected ? '服务器已连接' : '未连接'}
          </span>
        </div>
      </div>

      {/* 游戏卡片网格 */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-6 max-w-4xl w-full">
        <GameCard
          title="火柴人派对乱斗"
          subtitle="2-10人 · 限时5分钟"
          available
          onClick={createRoom}
          accent="#FFD23F"
          desc="手机扫码加入，PC大屏乱斗。随机地图、枪械武器掉落（6款枪械）、弹药换弹系统、最后看击杀数排名。"
        />
        <GameCard title="敬请期待" subtitle="更多游戏开发中" available={false} accent="#444" />
        <GameCard title="敬请期待" subtitle="更多游戏开发中" available={false} accent="#444" />
      </div>

      {/* 昵称输入 */}
      <div className="mt-12 w-full max-w-md">
        <label className="block text-sm text-ink-600 mb-2 tracking-wider">你的昵称（房主）</label>
        <input
          type="text"
          value={myNickname}
          onChange={(e) => setNickname(e.target.value.slice(0, 12))}
          maxLength={12}
          className="w-full bg-ink-800 border border-ink-700 focus:border-accent-yellow rounded-lg px-4 py-3 text-white outline-none transition-colors"
          placeholder="输入昵称"
        />
      </div>

      {/* 玩法说明 */}
      <div className="mt-10 max-w-2xl text-center text-ink-600 text-sm leading-relaxed">
        <p>房主点击游戏卡片创建房间 → 手机微信扫码加入 → 选色准备 → 房主开局</p>
        <p className="mt-1">所有运算在房主PC本地完成，服务器仅做消息中转，延迟极低。</p>
      </div>

      {/* 版权 */}
      <div className="absolute bottom-4 text-xs text-ink-600/60">
        © 2026 Stick Fight Party · 端侧权威运算架构
      </div>
    </div>
  );
}

function GameCard({
  title,
  subtitle,
  desc,
  available,
  onClick,
  accent,
}: {
  title: string;
  subtitle: string;
  desc?: string;
  available: boolean;
  onClick?: () => void;
  accent: string;
}) {
  return (
    <button
      disabled={!available}
      onClick={onClick}
      className={`group relative aspect-[4/5] rounded-2xl border-2 overflow-hidden transition-all ${
        available
          ? 'border-ink-700 hover:border-accent-yellow hover:scale-[1.02] cursor-pointer'
          : 'border-ink-800 opacity-40 cursor-not-allowed'
      }`}
      style={available ? { boxShadow: `0 0 0 0 ${accent}00` } : undefined}
    >
      <div
        className="absolute inset-0 opacity-20 group-hover:opacity-40 transition-opacity"
        style={{ background: `radial-gradient(circle at 50% 30%, ${accent}, transparent 70%)` }}
      />
      <div className="relative h-full flex flex-col justify-between p-5">
        <div>
          {/* 火柴人图标 */}
          {available && (
            <svg viewBox="0 0 100 100" className="w-16 h-16 mb-3" fill="none">
              <circle cx="50" cy="20" r="8" fill={accent} />
              <line x1="50" y1="28" x2="50" y2="60" stroke={accent} strokeWidth="3" />
              <line x1="35" y1="42" x2="65" y2="42" stroke={accent} strokeWidth="3" />
              <line x1="50" y1="60" x2="38" y2="80" stroke={accent} strokeWidth="3" />
              <line x1="50" y1="60" x2="62" y2="80" stroke={accent} strokeWidth="3" />
            </svg>
          )}
          {!available && <div className="text-4xl mb-3 opacity-50">?</div>}
        </div>
        <div>
          <h3 className="font-display text-2xl tracking-wide" style={{ color: available ? accent : '#666' }}>
            {title}
          </h3>
          <p className="text-xs text-ink-600 mt-1">{subtitle}</p>
          {desc && <p className="text-xs text-ink-600 mt-2 leading-relaxed">{desc}</p>}
        </div>
      </div>
    </button>
  );
}
