import { describe, expect, it } from 'vitest';
import type { RoomState } from '@bingo/shared';
import { simpleLott } from '@bingo/shared/fixtures';
import { buildGameView, newBingos } from './view';

// simpleLott rows: row index r holds r+1, r+16, r+31, r+46, r+61.
function room(called1: number[], currentGame: 1 | 2 = 1): RoomState {
  return {
    code: 'ABC234',
    game: { currentGame, called: { 1: called1, 2: [], 3: [], 4: [], 5: [] } },
    lotter: [simpleLott('A', { owner: 'Anna', label: 'Annas' }), simpleLott('E', { owner: 'Erik' }), simpleLott('N')],
  };
}

describe('buildGameView', () => {
  it('shows the current game, called numbers newest first with letters, and all lotter', () => {
    const view = buildGameView(room([5, 52, 70]), { me: 'Anna', mineOnly: false });
    expect(view.game).toBe(1);
    expect(view.called).toEqual([
      { number: 70, letter: 'O' },
      { number: 52, letter: 'G' },
      { number: 5, letter: 'B' },
    ]);
    expect(view.standings.map((s) => s.serial)).toEqual(['A', 'E', 'N']);
  });

  it('shows only my lotter when filtering, matching the owner case-insensitively', () => {
    const view = buildGameView(room([1, 16, 31, 46]), { me: ' anna ', mineOnly: true });
    expect(view.standings.map((s) => s.serial)).toEqual(['A']);
    expect(view.watch).toEqual([{ number: 61, letter: 'O', serials: ['A'] }]);
  });

  it('counts lotter with bingo in the current game', () => {
    expect(buildGameView(room([1, 16, 31, 46, 61]), { me: '', mineOnly: false }).bingoCount).toBe(3);
  });
});

describe('newBingos', () => {
  it('reports rows that became bingo since the previous state', () => {
    const before = room([1, 16, 31, 46]);
    const after = room([1, 16, 31, 46, 61]);
    expect(newBingos(before, after).map((b) => [b.serial, b.name, b.row])).toEqual([
      ['A', 'Annas', 0],
      ['E', 'E', 0],
      ['N', 'N', 0],
    ]);
  });

  it('reports nothing on first load, for unchanged bingos, or after switching game', () => {
    const won = room([1, 16, 31, 46, 61]);
    expect(newBingos(undefined, won)).toEqual([]);
    expect(newBingos(won, room([1, 16, 31, 46, 61, 5]))).toEqual([]);
    expect(newBingos(room([1, 16, 31, 46], 2), won)).toEqual([]);
  });
});

import { buildBrickorView } from './view';

describe('buildBrickorView', () => {
  function namedRoom(): RoomState {
    return {
      code: 'ABC234',
      game: { currentGame: 2, called: { 1: [], 2: [1, 16], 3: [], 4: [], 5: [] } },
      lotter: [
        simpleLott('Z', { label: 'Örjan 1', owner: 'Örjan' }),
        simpleLott('A2', { label: 'Anna 2', owner: 'Anna' }),
        simpleLott('X', { label: 'Åsa 1', owner: 'Åsa' }),
        simpleLott('A1', { label: 'Anna 1', owner: 'Anna' }),
        simpleLott('S'), // no label: sorted by serial
      ],
    };
  }

  it('shows every lott’s page for the current game, sorted by name with Swedish ordering', () => {
    const items = buildBrickorView(namedRoom(), { me: 'Anna', mineOnly: false });
    expect(items.map((i) => i.lott.serial)).toEqual(['A1', 'A2', 'S', 'X', 'Z']);
    expect(items.every((i) => i.page.game === 2 && i.page.called.has(16))).toBe(true);
  });

  it('respects the "mina lotter" filter', () => {
    const items = buildBrickorView(namedRoom(), { me: 'anna', mineOnly: true });
    expect(items.map((i) => i.lott.serial)).toEqual(['A1', 'A2']);
  });
});
