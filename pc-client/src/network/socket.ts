/**
 * 网络层 - Socket.IO 客户端封装
 * PC端作为房主端：创建房间、接收玩家输入、广播游戏状态
 */
import { io, Socket } from 'socket.io-client';
import type {
  ClientToServerMessage,
  ServerToClientMessage,
  PlayerInput,
  PlayerColor,
} from '@shared/types';

type ServerMessageHandler = (msg: ServerToClientMessage) => void;
type PlayerInputHandler = (playerId: string, input: PlayerInput) => void;

class NetworkClient {
  private socket: Socket | null = null;
  private serverHandlers: ServerMessageHandler[] = [];
  private inputHandlers: PlayerInputHandler[] = [];
  public isConnected = false;

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.socket?.connected) {
        resolve();
        return;
      }
      // 同源连接，使用相对路径
      this.socket = io({
        path: '/socket.io/',
        transports: ['websocket'],
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 500,
        reconnectionDelayMax: 3000,
      });

      this.socket.on('connect', () => {
        this.isConnected = true;
        console.log('[Net] 已连接 socket.id=' + this.socket!.id);
        resolve();
      });
      this.socket.on('disconnect', (reason) => {
        this.isConnected = false;
        console.log('[Net] 断开:', reason);
      });
      this.socket.on('connect_error', (err) => {
        console.error('[Net] 连接错误:', err.message);
        reject(err);
      });

      // 统一消息事件
      this.socket.on('message', (msg: ServerToClientMessage) => {
        this.serverHandlers.forEach((h) => h(msg));
      });
      // 玩家输入转发事件（服务端用 io.emit('player_input', ...) 转发）
      this.socket.on('player_input', (payload: { playerId: string; input: PlayerInput }) => {
        this.inputHandlers.forEach((h) => h(payload.playerId, payload.input));
      });
    });
  }

  onServerMessage(handler: ServerMessageHandler) {
    this.serverHandlers.push(handler);
    return () => {
      this.serverHandlers = this.serverHandlers.filter((h) => h !== handler);
    };
  }

  onPlayerInput(handler: PlayerInputHandler) {
    this.inputHandlers.push(handler);
    return () => {
      this.inputHandlers = this.inputHandlers.filter((h) => h !== handler);
    };
  }

  send(msg: ClientToServerMessage) {
    if (!this.socket?.connected) {
      console.warn('[Net] 未连接，丢弃消息:', msg.type);
      return;
    }
    this.socket.emit('message', msg);
  }

  /** 房主端广播游戏状态给房间内所有客户端 */
  broadcastState(msg: ServerToClientMessage) {
    if (!this.socket?.connected) return;
    this.socket.emit('message', msg);
  }

  // 便捷方法
  createRoom(maxPlayers?: number) {
    this.send({ type: 'create_room', maxPlayers });
  }
  joinRoom(roomCode: string, nickname: string) {
    this.send({ type: 'join_room', roomCode, nickname });
  }
  leaveRoom() {
    this.send({ type: 'leave_room' });
  }
  setReady(ready: boolean) {
    this.send({ type: 'player_ready', ready });
  }
  selectColor(color: PlayerColor) {
    this.send({ type: 'select_color', color });
  }
  selectSkin(skinId: string) {
    this.send({ type: 'select_skin', skinId });
  }
  startGame() {
    this.send({ type: 'start_game' });
  }
  kickPlayer(playerId: string) {
    this.send({ type: 'kick_player', playerId });
  }
  pauseGame(paused: boolean) {
    this.send({ type: 'pause_game', paused });
  }
  restartGame() {
    this.send({ type: 'restart_game' });
  }
  backToRoom() {
    this.send({ type: 'back_to_room' });
  }

  disconnect() {
    this.socket?.disconnect();
    this.socket = null;
    this.isConnected = false;
    this.serverHandlers = [];
    this.inputHandlers = [];
  }
}

export const network = new NetworkClient();
