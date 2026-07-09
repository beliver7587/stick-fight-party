import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useGameStore } from '../store/gameStore.ts';
import { type PlayerColor, type Player, type Room as RoomType } from '@shared/types';
import SkinPicker from '../components/SkinPicker.tsx';
import { SKIN_ID_MAP } from '@shared/skin-config';
import { LOCAL_PLAYER_DEFAULTS } from '../config/localPlayer.ts';

export default function Room() {
  // ===== 新增：获取本地玩家状态和方法 =====
  const {
    room,
    hostToken,
    myPlayerId,
    leaveRoom,
    startGame,
    kickPlayer,
    localPlayerId,
    localPlayerNickname,
    localPlayerColor,
    isLocalPlayerJoined,
    joinLocalPlayer,
    leaveLocalPlayer,
    localPlayerSkinId,
    selectLocalPlayerSkin,
    selectColor,
    toggleReady
  } = useGameStore() as {
    room: RoomType;
    hostToken: string | null;
    myPlayerId: string | null;
    leaveRoom: () => void;
    startGame: () => void;
    kickPlayer: (id: string) => void;
    localPlayerId: string | null;
    localPlayerNickname: string;
    localPlayerColor: PlayerColor;
    isLocalPlayerJoined: boolean;
    joinLocalPlayer: () => void;
    leaveLocalPlayer: () => void;
    localPlayerSkinId: string;
    selectLocalPlayerSkin: (skinId: string) => void;
    selectColor: (color: PlayerColor) => void;
    toggleReady: () => void;
  };
  
  const [copied, setCopied] = useState(false);

  if (!room) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <p className="text-ink-600">房间信息加载中...</p>
      </div>
    );
  }

  // ===== 改进：PC端是房主（设备），不需要玩家准备状态 =====
  const onlinePlayers = room.players.filter((p: Player) => p.online);
  const totalPlayers = onlinePlayers.length + (isLocalPlayerJoined ? 1 : 0);
  const canStart = totalPlayers >= 2;
  const isRoomFull = totalPlayers >= room.maxPlayers;
  const isGamePlaying = room.phase === 'playing';
  const canJoinLocalPlayer = !isRoomFull && !isGamePlaying && !isLocalPlayerJoined;

  const mobileUrl = hostToken 
    ? `${window.location.origin}/m/?room=${room.roomCode}&token=${hostToken}`
    : `${window.location.origin}/m/?room=${room.roomCode}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(mobileUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  const handleSelectSkin = (skinId: string) => {
    selectLocalPlayerSkin(skinId);
    
    const skin = SKIN_ID_MAP[skinId];
    if (skin) {
      // 【修复】颜色必须转大写，否则服务端验证失败（PLAYER_COLORS是大写格式）
      const colorHex = `#${skin.baseColor.toString(16).padStart(6, '0').toUpperCase()}` as PlayerColor;
      selectColor(colorHex);
    }
  };

  return (
    <div className="w-full h-full flex flex-col lg:flex-row gap-6 p-6 overflow-auto scrollbar-hide">
      {/* 左侧：房间号 + 二维码 + 玩家列表 */}
      <div className="flex-1 lg:max-w-md flex flex-col gap-6">
        {/* 顶部栏 */}
        <div className="flex items-center justify-between">
          <button
            onClick={leaveRoom}
            className="text-ink-600 hover:text-white transition-colors flex items-center gap-2"
          >
            <span>←</span> 返回大厅
          </button>
          <div className="text-xs text-ink-600">房主: PC端设备（你）</div>
        </div>

        {/* 房间号 + 二维码 */}
        <div className="bg-ink-800/60 border border-ink-700 rounded-2xl p-6 backdrop-blur-sm">
          <div className="text-xs text-ink-600 tracking-widest mb-1">房间号</div>
          <div className="font-display text-5xl tracking-[0.3em] text-accent-yellow text-glow mb-4">
            {room.roomCode}
          </div>
          <div className="flex gap-4 items-start">
            <div className="bg-white p-3 rounded-xl">
              <QRCodeSVG value={mobileUrl} size={140} level="M" />
            </div>
            <div className="flex-1">
              <p className="text-sm text-white mb-2">微信扫码加入</p>
              <p className="text-xs text-ink-600 mb-3 leading-relaxed">
                手机扫码自动进入控制端，或访问下方链接：
              </p>
              <button
                onClick={copyLink}
                className="w-full text-left text-xs bg-ink-900 border border-ink-700 rounded px-2 py-1.5 text-accent-cyan hover:border-accent-cyan transition-colors truncate"
              >
                {copied ? '✓ 已复制' : mobileUrl}
              </button>
            </div>
          </div>
        </div>

        {/* 玩家列表 */}
        <div className="bg-ink-800/60 border border-ink-700 rounded-2xl p-4 flex-1">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-xl tracking-wide">玩家列表</h3>
            <span className="text-xs text-ink-600">
              {totalPlayers}/{room.maxPlayers}
            </span>
          </div>
          <div className="space-y-2">
            {/* ===== 显示所有玩家（包括本地玩家） ===== */}
            {onlinePlayers.map((p: Player) => (
              <PlayerRow
                key={p.id}
                player={p}
                isMe={p.id === myPlayerId}
                canKick={p.id !== room.hostId}
                onKick={() => p.id === localPlayerId ? leaveLocalPlayer() : kickPlayer(p.id)}
                isLocalPlayer={p.id === localPlayerId}
              />
            ))}
            {/* ===== 无玩家提示 ===== */}
            {onlinePlayers.length === 0 && (
              <p className="text-ink-600 text-sm text-center py-4">等待玩家扫码加入...</p>
            )}
          </div>

          {/* ===== 新增：「电脑加入」按钮 ===== */}
          <button
            onClick={isLocalPlayerJoined ? leaveLocalPlayer : joinLocalPlayer}
            disabled={!canJoinLocalPlayer && !isLocalPlayerJoined}
            className={`w-full mt-4 py-3 rounded-xl font-display text-lg tracking-wide transition-all ${
              isLocalPlayerJoined
                ? 'bg-accent-red/80 text-white hover:bg-accent-red'
                : canJoinLocalPlayer
                  ? 'bg-accent-cyan/80 text-ink-950 hover:bg-accent-cyan'
                  : 'bg-ink-800 text-ink-600 cursor-not-allowed'
            }`}
          >
            {isLocalPlayerJoined ? '退出电脑玩家' : isRoomFull ? '房间已满' : isGamePlaying ? '游戏进行中' : '电脑加入'}
          </button>
        </div>

        {/* 开局按钮 */}
        <button
          disabled={!canStart}
          onClick={startGame}
          className={`w-full py-4 rounded-xl font-display text-2xl tracking-widest transition-all ${
            canStart
              ? 'bg-accent-yellow text-ink-950 hover:scale-[1.02] glow-yellow'
              : 'bg-ink-800 text-ink-600 cursor-not-allowed'
          }`}
        >
          {totalPlayers < 2 ? '至少需要2人' : '开 始 游 戏'}
        </button>
      </div>

      {/* 右侧：规则说明区 + 皮肤选择区 */}
      <div className="flex-1 flex flex-col gap-6">
        {/* 规则说明区 */}
        <div className="bg-ink-800/60 border border-ink-700 rounded-2xl p-6 backdrop-blur-sm">
          <div className="text-xs text-ink-600 bg-ink-900/60 px-2 py-1 rounded inline-block mb-4">
            游戏规则 · 快速了解
          </div>
          <h2 className="font-display text-2xl tracking-wide text-accent-yellow mb-4">游戏规则</h2>
          <div className="space-y-3 text-white">
            {/* 规则要点列表 */}
            <RuleItem
              title="枪械战斗"
              content="6款枪械武器：手枪、冲锋枪、霰弹枪、突击步枪、狙击枪、榴弹发射器。不同射击模式：半自动、全自动、泵动式、栓动式。"
              icon="🔫"
            />
            <RuleItem
              title="弹药系统"
              content="每把枪有独立弹匣容量，打光后按R键换弹，或自动换弹。不同武器换弹时长不同，换弹期间无法射击。"
              icon="📦"
            />
            <RuleItem
              title="血量机制"
              content="每位玩家初始血量100点，受击会扣血。血量归零即死亡，死亡后会在数秒后重生。重生后短暂无敌，避免连续受击。"
              icon="❤️"
            />
            <RuleItem
              title="武器拾取"
              content="地面随机刷新枪械武器，拾取替换当前武器。武器自带满弹匣，合理选择武器应对不同距离战斗。"
              icon="✨"
            />
            <RuleItem
              title="胜利条件"
              content="5分钟对战后统计击杀数，击杀最多者获胜。连续击杀会显示连杀提示，击败敌人获得积分。"
              icon="🏆"
            />
            <RuleItem
              title="手机操控"
              content="手机端玩家通过虚拟摇杆控制移动，点击按钮跳跃和攻击。PC端玩家通过键盘操控（WASD移动，空格跳跃，鼠标点击攻击，R键换弹）。"
              icon="📱"
            />
          </div>
        </div>

        {/* 皮肤选择区 */}
        <div className="bg-ink-800/60 border border-ink-700 rounded-2xl p-6 backdrop-blur-sm">
          <div className="text-xs text-ink-600 bg-ink-900/60 px-2 py-1 rounded inline-block mb-4">
            角色外观 · 自定义皮肤
          </div>
          <SkinPicker
            selectedSkinId={localPlayerSkinId || 'free_red'}
            onSelectSkin={handleSelectSkin}
          />
        </div>
      </div>
    </div>
  );
}

function PlayerRow({
  player,
  isMe,
  canKick,
  onKick,
  isLocalPlayer = false,
}: {
  player: Player;
  isMe: boolean;
  canKick: boolean;
  onKick: () => void;
  isLocalPlayer?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 bg-ink-900/50 rounded-lg px-3 py-2.5 border border-ink-700/50">
      <div className="w-6 h-6 rounded-full border-2 border-white/20" style={{ background: player.color }} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm text-white truncate">{player.nickname}</span>
          {player.isHost && <span className="text-xs text-accent-yellow">★房主</span>}
          {isLocalPlayer && <span className="text-xs text-accent-cyan">PC</span>}
          {isMe && !isLocalPlayer && <span className="text-xs text-accent-cyan">（你）</span>}
        </div>
      </div>
      {player.ready ? (
        <span className="text-xs text-accent-green font-medium">✓ 已准备</span>
      ) : (
        <span className="text-xs text-ink-600">未准备</span>
      )}
      {canKick && (
        <button
          onClick={onKick}
          className="text-xs text-accent-red/60 hover:text-accent-red transition-colors"
        >
          {isLocalPlayer ? '退出' : '踢出'}
        </button>
      )}
    </div>
  );
}

function RuleItem({ title, content, icon }: { title: string; content: string; icon: string }) {
  return (
    <div className="flex items-start gap-3 bg-ink-900/30 rounded-lg p-3 border border-ink-700/30">
      <div className="text-2xl mt-0.5">{icon}</div>
      <div className="flex-1">
        <h3 className="font-medium text-accent-cyan mb-1">{title}</h3>
        <p className="text-sm text-ink-400 leading-relaxed">{content}</p>
      </div>
    </div>
  );
}