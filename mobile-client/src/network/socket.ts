/**
 * 移动端网络层 - Socket.IO 客户端
 * 仅上报操作指令 + 接收极简状态（击杀、倒计时、结算）
 */
import { io, Socket } from 'socket.io-client';
import type {
  ServerToClientMessage,
  ClientToServerMessage,
  PlayerInput,
  PlayerColor,
} from '@shared/types';

type MessageHandler = (msg: ServerToClientMessage) => void;

class MobileNetwork {
  private socket: Socket | null = null;
  private handlers: MessageHandler[] = [];
  public connected = false;

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.socket?.connected) {
        resolve();
        return;
      }
      this.socket = io({
        path: '/socket.io/',
        transports: ['websocket'],
        reconnection: true,
        reconnectionAttempts: 20,
        reconnectionDelay: 500,
        reconnectionDelayMax: 3000,
      });

      this.socket.on('connect', () => {
        this.connected = true;
        resolve();
      });
      this.socket.on('disconnect', () => { this.connected = false; });
      this.socket.on('connect_error', (e) => reject(e));
      this.socket.on('message', (msg: ServerToClientMessage) => {
        this.handlers.forEach((h) => h(msg));
      });
    });
  }

  onMessage(handler: MessageHandler) {
    this.handlers.push(handler);
    return () => { this.handlers = this.handlers.filter((h) => h !== handler); };
  }

  send(msg: ClientToServerMessage) {
    if (!this.socket?.connected) return;
    this.socket.emit('message', msg);
  }

  joinRoom(roomCode: string, nickname: string, hostToken?: string) {
    this.send({ type: 'join_room', roomCode, nickname, hostToken });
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
  setNickname(nickname: string) {
    this.send({ type: 'set_nickname', nickname });
  }
  sendInput(input: PlayerInput) {
    this.send({ type: 'player_input', input });
  }

  disconnect() {
    this.socket?.disconnect();
    this.socket = null;
    this.connected = false;
    this.handlers = [];
  }
}

export const network = new MobileNetwork();
