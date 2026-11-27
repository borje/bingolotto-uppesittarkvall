import { describe, expect, it } from 'vitest';
import type { GameState } from '@bingo/shared';
import { simpleLott } from '@bingo/shared/fixtures';
import { buildLottPages } from './lottpages';

// simpleLott rows: row index r holds r+1, r+16, r+31, r+46, r+61.
const game = (currentGame: GameState['currentGame'], called: Partial<GameState['called']>): GameState => ({
  currentGame,
  called: { 1: [], 2: [], 3: [], 4: [], 5: [], ...called },
});

describe('buildLottPages', () => {
  it('gives five pages named like the paper lott, marking the current game', () => {
    const pages = buildLottPages(simpleLott('A'), game(2, {}));
    expect(pages.map((p) => [p.game, p.title, p.isCurrent])).toEqual([
      [1, 'Ettans bingo', false],
      [2, 'Tvåans bingo', true],
      [3, 'Treans bingo', false],
      [4, 'Fyrans bingo', false],
      [5, 'Femmans bingo', false],
    ]);
  });

  it('uses each game’s own called numbers for hits, bingo rows and status', () => {
    const pages = buildLottPages(simpleLott('A'), game(1, { 1: [1, 16, 31, 46, 61], 3: [2, 17, 32, 47] }));
    expect(pages[0]).toMatchObject({ called: new Set([1, 16, 31, 46, 61]), bingoRows: [0], status: 'BINGO' });
    expect(pages[2]).toMatchObject({ bingoRows: [], status: '1 kvar' });
    expect(pages[1]).toMatchObject({ status: '5 kvar' });
  });

  it('marks pages that are missing from the lott', () => {
    const lott = simpleLott('A');
    lott.brickor = lott.brickor.filter((b) => b.game !== 4);
    const page = buildLottPages(lott, game(1, {}))[3]!;
    expect(page).toMatchObject({ game: 4, bricka: undefined, status: 'Sidan saknas' });
  });

  it('counts several bingo rows', () => {
    const pages = buildLottPages(simpleLott('A'), game(1, { 1: [1, 16, 31, 46, 61, 2, 17, 32, 47, 62] }));
    expect(pages[0]!.status).toBe('BINGO ×2');
  });
});

describe('buildLottPages close rows', () => {
  it('lists the rows that are one number from bingo, but not rows that already have bingo', () => {
    // row 0 complete (bingo), row 1 missing 62, row 2 missing 48 + 63
    const called = [1, 16, 31, 46, 61, 2, 17, 32, 47, 3, 18, 33];
    const page = buildLottPages(simpleLott('A'), game(1, { 1: called }))[0]!;
    expect(page.bingoRows).toEqual([0]);
    expect(page.closeRows).toEqual([1]);
  });
});
