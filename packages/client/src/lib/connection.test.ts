import { describe, expect, it } from 'vitest';
import type { ClientMessage, RoomState, ServerMessage } from '@bingo/shared';
import { simpleLott } from '@bingo/shared/fixtures';
import { RoomConnection, type ConnectionSnapshot, type SocketLike } from './connection';

/** Fake WebSocket at the network boundary. */
class FakeSocket implements SocketLike {
  sent: ClientMessage[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  closed = false;
  constructor(readonly url: string) {}
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.closed = true;
  }
  // test helpers
  open() {
    this.onopen?.();
  }
  receive(msg: ServerMessage) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
  drop(code = 1006) {
    this.onclose?.({ code });
  }
}

const roomState = (called: number[] = []): RoomState => ({
  code: 'ABC234',
  game: { currentGame: 1, called: { 1: called, 2: [], 3: [], 4: [], 5: [] } },
  lotter: [simpleLott('A', { owner: 'Anna' })],
});

function setup() {
  const sockets: FakeSocket[] = [];
  const timers: { fn: () => void; ms: number }[] = [];
  const snapshots: ConnectionSnapshot[] = [];
  const bingos: string[] = [];
  const conn = new RoomConnection('ABC234', {
    url: (code) => `ws://test/ws?room=${code}`,
    createSocket: (url) => {
      const s = new FakeSocket(url);
      sockets.push(s);
      return s;
    },
    setTimer: (fn, ms) => timers.push({ fn, ms }),
  });
  conn.subscribe((s) => snapshots.push(s));
  conn.onBingo((list) => bingos.push(...list.map((b) => `${b.serial}:${b.row}`)));
  return { conn, sockets, timers, snapshots, bingos, last: () => snapshots[snapshots.length - 1]! };
}

describe('RoomConnection', () => {
  it('connects to the room and exposes the room state it receives', () => {
    const { sockets, last } = setup();
    expect(sockets[0]!.url).toBe('ws://test/ws?room=ABC234');
    expect(last().status).toBe('connecting');
    sockets[0]!.open();
    sockets[0]!.receive({ type: 'state', room: roomState() });
    expect(last()).toMatchObject({ status: 'open', room: { code: 'ABC234' } });
  });

  it('applies game updates on top of the room state', () => {
    const { sockets, last } = setup();
    sockets[0]!.open();
    sockets[0]!.receive({ type: 'state', room: roomState() });
    sockets[0]!.receive({ type: 'game', game: { currentGame: 2, called: { 1: [5], 2: [], 3: [], 4: [], 5: [] } } });
    expect(last().room?.game.currentGame).toBe(2);
    expect(last().room?.lotter).toHaveLength(1);
  });

  it('sends commands and shows server errors until the next successful update', () => {
    const { conn, sockets, last } = setup();
    sockets[0]!.open();
    sockets[0]!.receive({ type: 'state', room: roomState() });
    conn.send({ type: 'call', game: 1, number: 52 });
    expect(sockets[0]!.sent).toEqual([{ type: 'call', game: 1, number: 52 }]);
    sockets[0]!.receive({ type: 'error', message: 'G 52 är redan ropat i spel 1' });
    expect(last().error).toBe('G 52 är redan ropat i spel 1');
    sockets[0]!.receive({ type: 'game', game: roomState([52]).game });
    expect(last().error).toBeUndefined();
  });

  it('refuses to send while not connected', () => {
    const { conn, last } = setup();
    conn.send({ type: 'call', game: 1, number: 52 });
    expect(last().error).toBe('Inte ansluten – försök igen om en stund');
  });

  it('reconnects with growing delays after the connection drops and keeps showing the last state', () => {
    const { sockets, timers, last } = setup();
    sockets[0]!.open();
    sockets[0]!.receive({ type: 'state', room: roomState([5]) });
    sockets[0]!.drop();
    expect(last()).toMatchObject({ status: 'reconnecting', room: { game: { called: { 1: [5] } } } });
    timers[0]!.fn();
    sockets[1]!.drop();
    timers[1]!.fn();
    expect(timers.map((t) => t.ms)).toEqual([1000, 2000]);
    sockets[2]!.open();
    sockets[2]!.receive({ type: 'state', room: roomState([5, 7]) });
    expect(last()).toMatchObject({ status: 'open', room: { game: { called: { 1: [5, 7] } } } });
    sockets[2]!.drop();
    expect(timers[2]!.ms).toBe(1000); // backoff resets after a successful connection
  });

  it('stops for good when the room does not exist', () => {
    const { sockets, timers, last } = setup();
    sockets[0]!.receive({ type: 'error', message: 'Rummet ABC234 finns inte' });
    sockets[0]!.drop(4404);
    expect(last()).toMatchObject({ status: 'not-found', error: 'Rummet ABC234 finns inte' });
    expect(timers).toEqual([]);
  });

  it('announces new bingos, but not the ones already there when connecting', () => {
    const { sockets, bingos } = setup();
    sockets[0]!.open();
    sockets[0]!.receive({ type: 'state', room: roomState([2, 17, 32, 47, 62]) }); // row 1 already bingo
    sockets[0]!.receive({ type: 'game', game: roomState([2, 17, 32, 47, 62, 1, 16, 31, 46, 61]).game });
    expect(bingos).toEqual(['A:0']);
  });

  it('closes the socket and stops reconnecting when closed', () => {
    const { conn, sockets, timers } = setup();
    sockets[0]!.open();
    conn.close();
    sockets[0]!.drop(1000);
    expect(sockets[0]!.closed).toBe(true);
    expect(timers).toEqual([]);
  });
});
