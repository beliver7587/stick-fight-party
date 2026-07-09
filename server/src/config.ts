/**
 * 服务器配置
 * 通过环境变量覆盖默认值，便于部署时调整
 */
export const SERVER_CONFIG = {
  // HTTP/WS 监听端口
  port: Number(process.env.PORT ?? 3000),

  // 跨域白名单：部署时通过 ALLOWED_ORIGINS 配置（逗号分隔）
  // 例：https://game.example.com,https://ctrl.example.com
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '*').split(',').map((s) => s.trim()),

  // 房间号长度
  roomCodeLength: 6,

  // 房间空闲清理：房主离开后房间销毁前的宽限时间（ms）
  roomGracePeriod: 30_000,

  // 空房间自动清理时间（无任何玩家）
  emptyRoomTtl: 5 * 60 * 1000,

  // 单房间最大玩家数上限
  defaultMaxPlayers: 10,

  // 心跳检测间隔
  pingInterval: 10_000,
  pingTimeout: 25_000,
} as const;
