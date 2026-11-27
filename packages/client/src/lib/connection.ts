import type { ClientMessage, RoomState, ServerMessage } from '@bingo/shared';
import { newBingos, type NewBingo } from './view';

/** The subset of the browser WebSocket used here (so tests can fake the network). */
export interface SocketLike {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((ev: { data: string }) => void) | null;
  onclose: ((ev: { code: number }) => void) | null;
}

export type ConnectionStatus = 'connecting' | 'open' | 'reconnecting' | 'not-found' | 'closed';

export interface ConnectionSnapshot {
  status: ConnectionStatus;
  room?: RoomState;
  error?: string;
}

export interface ConnectionDeps {
  url: (code: string) => string;
  createSocket: (url: string) => SocketLike;
  setTimer: (fn: () => void, ms: number) => void;
}

const NOT_FOUND_CLOSE_CODE = 4404;
const MIN_DELAY = 1000;
const MAX_DELAY = 15000;

export function browserDeps(): ConnectionDeps {
  return {
    url: (code) => {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${location.host}/ws?room=${encodeURIComponent(code)}`;
    },
    createSocket: (url) => new WebSocket(url) as unknown as SocketLike,
    setTimer: (fn, ms) => void setTimeout(fn, ms),
  };
}

/** Live connection to one room: keeps the latest room state, reconnects, and announces new bingos. */
export class RoomConnection {
  private snapshot: ConnectionSnapshot = { status: 'connecting' };
  private socket?: SocketLike;
  private delay = MIN_DELAY;
  private closedByUser = false;
  private readonly listeners = new Set<(s: ConnectionSnapshot) => void>();
  private readonly bingoListeners = new Set<(b: NewBingo[]) => void>();

  constructor(
    readonly code: string,
    private readonly deps: ConnectionDeps = browserDeps(),
  ) {
    this.connect();
  }

  subscribe(listener: (s: ConnectionSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => this.listeners.delete(listener);
  }

  onBingo(listener: (b: NewBingo[]) => void): () => void {
    this.bingoListeners.add(listener);
    return () => this.bingoListeners.delete(listener);
  }

  send(msg: ClientMessage): void {
    if (this.snapshot.status !== 'open' || !this.socket) {
      this.update({ error: 'Inte ansluten – försök igen om en stund' });
      return;
    }
    this.socket.send(JSON.stringify(msg));
  }

  close(): void {
    this.closedByUser = true;
    this.socket?.close();
    this.update({ status: 'closed' });
  }

  private connect(): void {
    const socket = this.deps.createSocket(this.deps.url(this.code));
    this.socket = socket;
    socket.onopen = () => {
      this.delay = MIN_DELAY;
      this.update({ status: 'open' });
    };
    socket.onmessage = (ev) => this.receive(JSON.parse(ev.data) as ServerMessage);
    socket.onclose = (ev) => {
      if (this.closedByUser) return;
      if (ev.code === NOT_FOUND_CLOSE_CODE) {
        this.update({ status: 'not-found' });
        return;
      }
      this.update({ status: 'reconnecting' });
      this.deps.setTimer(() => this.connect(), this.delay);
      this.delay = Math.min(this.delay * 2, MAX_DELAY);
    };
  }

  private receive(msg: ServerMessage): void {
    if (msg.type === 'error') {
      this.update({ error: msg.message });
      return;
    }
    const prev = this.snapshot.room;
    const room: RoomState | undefined =
      msg.type === 'state' ? msg.room : prev ? { ...prev, game: msg.game } : undefined;
    if (!room) return;
    this.update({ room, error: undefined });
    const bingos = newBingos(prev, room);
    if (bingos.length > 0) for (const l of this.bingoListeners) l(bingos);
  }

  private update(change: Partial<ConnectionSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...change };
    for (const l of this.listeners) l(this.snapshot);
  }
}
