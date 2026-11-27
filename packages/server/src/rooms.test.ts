import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RoomService } from './rooms';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'bingo-rooms-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const service = (opts: Partial<ConstructorParameters<typeof RoomService>[0]> = {}) =>
  new RoomService({ dataDir: dir, retentionDays: 30, ...opts });

describe('RoomService rooms', () => {
  it('creates a room with a 6-character code, game 1 and nothing called', () => {
    const room = service().create();
    expect(room.code).toMatch(/^[A-Z2-9]{6}$/);
    expect(room.game).toEqual({ currentGame: 1, called: { 1: [], 2: [], 3: [], 4: [], 5: [] } });
    expect(room.lotter).toEqual([]);
  });

  it('finds a room by code regardless of case and spacing, and returns undefined for unknown codes', () => {
    const rooms = service();
    const { code } = rooms.create();
    expect(rooms.get(` ${code.toLowerCase()} `)?.code).toBe(code);
    expect(rooms.get('NOSUCH')).toBeUndefined();
  });

  it('keeps rooms after a restart', () => {
    const { code } = service().create();
    expect(service().get(code)?.code).toBe(code);
  });
});

describe('RoomService called numbers', () => {
  it('records called numbers per game in calling order, and keeps them after a restart', () => {
    const rooms = service();
    const { code } = rooms.create();
    rooms.callNumber(code, 1, 52);
    rooms.callNumber(code, 1, 7);
    rooms.callNumber(code, 2, 70);
    expect(service().get(code)?.game.called).toEqual({ 1: [52, 7], 2: [70], 3: [], 4: [], 5: [] });
  });

  it('rejects numbers outside 1–75 and numbers already called in that game', () => {
    const rooms = service();
    const { code } = rooms.create();
    rooms.callNumber(code, 1, 52);
    expect(() => rooms.callNumber(code, 1, 0)).toThrow('1–75');
    expect(() => rooms.callNumber(code, 1, 76)).toThrow('1–75');
    expect(() => rooms.callNumber(code, 1, 2.5)).toThrow('1–75');
    expect(() => rooms.callNumber(code, 1, 52)).toThrow('G 52 är redan ropat');
    expect(() => rooms.callNumber(code, 2, 52)).not.toThrow();
  });

  it('removes a wrongly entered number', () => {
    const rooms = service();
    const { code } = rooms.create();
    rooms.callNumber(code, 1, 52);
    rooms.callNumber(code, 1, 7);
    rooms.uncallNumber(code, 1, 52);
    expect(rooms.get(code)?.game.called[1]).toEqual([7]);
  });

  it('switches the current game and keeps it after a restart', () => {
    const rooms = service();
    const { code } = rooms.create();
    rooms.setGame(code, 3);
    expect(service().get(code)?.game.currentGame).toBe(3);
    expect(() => rooms.setGame(code, 6 as never)).toThrow('1–5');
  });

  it('throws a not-found error for unknown rooms', () => {
    expect(() => service().callNumber('NOSUCH', 1, 5)).toThrow('Rummet NOSUCH finns inte');
  });
});

import { simpleLott } from '@bingo/shared/fixtures';

describe('RoomService lotter', () => {
  it('adds lotter and keeps them after a restart', () => {
    const rooms = service();
    const { code } = rooms.create();
    rooms.upsertLotter(code, [simpleLott('A', { owner: 'Anna' }), simpleLott('B')]);
    expect(service().get(code)?.lotter.map((l) => [l.serial, l.owner])).toEqual([
      ['A', 'Anna'],
      ['B', undefined],
    ]);
  });

  it('replaces a lott with the same serial instead of adding a duplicate', () => {
    const rooms = service();
    const { code } = rooms.create();
    rooms.upsertLotter(code, [simpleLott('A', { label: 'old' }), simpleLott('B')]);
    rooms.upsertLotter(code, [simpleLott('A', { label: 'new' })]);
    expect(rooms.get(code)?.lotter.map((l) => [l.serial, l.label])).toEqual([
      ['A', 'new'],
      ['B', undefined],
    ]);
  });

  it('rejects the whole import if any lott has errors, and says what is wrong', () => {
    const rooms = service();
    const { code } = rooms.create();
    const broken = simpleLott('BAD');
    broken.brickor[0]!.rows[0]![0] = null;
    expect(() => rooms.upsertLotter(code, [simpleLott('A'), broken])).toThrow('oläslig ruta');
    expect(rooms.get(code)?.lotter).toEqual([]);
  });

  it('rejects malformed lotter sent by a client', () => {
    const rooms = service();
    const { code } = rooms.create();
    expect(() => rooms.upsertLotter(code, [{ serial: 'X' } as never])).toThrow('brickor saknas');
  });

  it('moves an edited lott to its new serial, keeping its place in the list', () => {
    const rooms = service();
    const { code } = rooms.create();
    rooms.upsertLotter(code, [simpleLott('A'), simpleLott('B'), simpleLott('C')]);
    rooms.upsertLotter(code, [simpleLott('B2', { label: 'edited' })], 'B');
    expect(rooms.get(code)?.lotter.map((l) => [l.serial, l.label])).toEqual([
      ['A', undefined],
      ['B2', 'edited'],
      ['C', undefined],
    ]);
  });

  it('replaces the other lott when an edited lott gets a serial that already exists', () => {
    const rooms = service();
    const { code } = rooms.create();
    rooms.upsertLotter(code, [simpleLott('A'), simpleLott('B')]);
    rooms.upsertLotter(code, [simpleLott('B', { label: 'edited' })], 'A');
    expect(rooms.get(code)?.lotter.map((l) => [l.serial, l.label])).toEqual([['B', 'edited']]);
  });

  it('keeps the original lott when an edit is rejected', () => {
    const rooms = service();
    const { code } = rooms.create();
    rooms.upsertLotter(code, [simpleLott('A')]);
    const broken = simpleLott('A2');
    broken.brickor[0]!.rows[0]![0] = null;
    expect(() => rooms.upsertLotter(code, [broken], 'A')).toThrow('oläslig ruta');
    expect(rooms.get(code)?.lotter.map((l) => l.serial)).toEqual(['A']);
  });

  it('only accepts replaces together with exactly one lott', () => {
    const rooms = service();
    const { code } = rooms.create();
    rooms.upsertLotter(code, [simpleLott('A')]);
    expect(() => rooms.upsertLotter(code, [simpleLott('B'), simpleLott('C')], 'A')).toThrow();
    expect(rooms.get(code)?.lotter.map((l) => l.serial)).toEqual(['A']);
  });

  it('deletes a lott by serial', () => {
    const rooms = service();
    const { code } = rooms.create();
    rooms.upsertLotter(code, [simpleLott('A'), simpleLott('B')]);
    rooms.deleteLott(code, 'A');
    expect(rooms.get(code)?.lotter.map((l) => l.serial)).toEqual(['B']);
  });
});

describe('RoomService retention', () => {
  const DAY = 24 * 60 * 60 * 1000;

  it('deletes rooms with no activity for longer than the retention period, and keeps the others', () => {
    let now = 0;
    const rooms = service({ retentionDays: 30, now: () => now });
    const stale = rooms.create().code;
    const active = rooms.create().code;
    now = 20 * DAY;
    rooms.callNumber(active, 1, 5); // activity keeps it alive
    now = 31 * DAY;
    expect(rooms.purgeExpired()).toEqual([stale]);
    const afterRestart = service({ now: () => now });
    expect(afterRestart.get(stale)).toBeUndefined();
    expect(afterRestart.get(active)).toBeDefined();
  });

  it('keeps a room that is exactly at the retention limit', () => {
    let now = 0;
    const rooms = service({ retentionDays: 30, now: () => now });
    rooms.create();
    now = 30 * DAY;
    expect(rooms.purgeExpired()).toEqual([]);
  });
});

describe('RoomService reset called numbers', () => {
  function roomWithCalls() {
    const rooms = service();
    const { code } = rooms.create();
    rooms.callNumber(code, 1, 5);
    rooms.callNumber(code, 1, 20);
    rooms.callNumber(code, 2, 70);
    rooms.setGame(code, 2);
    rooms.upsertLotter(code, [simpleLott('A')]);
    return { rooms, code };
  }

  it('clears one game and leaves the other games, the current game and the lotter alone', () => {
    const { rooms, code } = roomWithCalls();
    rooms.resetCalled(code, 1);
    const room = service().get(code)!;
    expect(room.game).toEqual({ currentGame: 2, called: { 1: [], 2: [70], 3: [], 4: [], 5: [] } });
    expect(room.lotter.map((l) => l.serial)).toEqual(['A']);
  });

  it('clears every game when no game is given', () => {
    const { rooms, code } = roomWithCalls();
    rooms.resetCalled(code);
    expect(service().get(code)!.game).toEqual({ currentGame: 2, called: { 1: [], 2: [], 3: [], 4: [], 5: [] } });
  });

  it('rejects an invalid game', () => {
    const { rooms, code } = roomWithCalls();
    expect(() => rooms.resetCalled(code, 9 as never)).toThrow('1–5');
  });
});
