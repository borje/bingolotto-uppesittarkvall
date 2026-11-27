import { describe, expect, it } from 'vitest';
import { evaluateGame } from './game';
import { simpleLott } from './fixtures';
import type { Lott, Row } from './lott';

// simpleBricka: row r holds r+1, r+16, r+31, r+46, r+61 (row index 0 = 1,16,31,46,61).

/** Like simpleLott but the I column is shifted up one row: row index 0 = 1,17,31,46,61, row 14 = 15,16,45,60,75. */
function shiftedLott(serial: string, extra: Partial<Lott> = {}): Lott {
  const lott = simpleLott(serial, extra);
  for (const b of lott.brickor)
    b.rows = b.rows.map((_, r) => [r + 1, ((r + 1) % 15) + 16, r + 31, r + 46, r + 61] as Row);
  return lott;
}

describe('evaluateGame standings', () => {
  it('starts every lott at 5 missing with no bingo', () => {
    const { standings } = evaluateGame([simpleLott('A')], 1, []);
    expect(standings).toEqual([
      expect.objectContaining({ serial: 'A', hasBricka: true, nextMissing: 5, rowsAtNextMissing: 15, bingoRows: [] }),
    ]);
  });

  it('sorts the lott with the fewest missing on its best row first', () => {
    const { standings } = evaluateGame([shiftedLott('C'), simpleLott('A')], 1, [1, 16, 31, 46]);
    expect(standings.map((s) => [s.serial, s.nextMissing, s.rowsAtNextMissing])).toEqual([
      ['A', 1, 1],
      ['C', 2, 1],
    ]);
  });

  it('breaks ties by number of rows at that distance', () => {
    // R is simpleLott with the G cells of row index 1 (47) and row index 5 (51) swapped.
    const r = simpleLott('R', { label: 'Anna' });
    r.brickor[0]!.rows[1]![3] = 51;
    r.brickor[0]!.rows[5]![3] = 47;
    const called = [1, 16, 31, 46, 2, 17, 32, 47];
    // simple: row0 missing 61, row1 missing 62 → 1 left on 2 rows.
    // R: row0 missing 61, row1 = 2,17,32,51,62 missing 51,62 → 1 left on 1 row.
    const { standings } = evaluateGame([r, simpleLott('S', { label: 'Örjan' })], 1, called);
    expect(standings.map((s) => [s.serial, s.nextMissing, s.rowsAtNextMissing])).toEqual([
      ['S', 1, 2],
      ['R', 1, 1],
    ]);
  });

  it('breaks remaining ties by label with Swedish ordering', () => {
    const { standings } = evaluateGame(
      [simpleLott('Z', { label: 'Örjan' }), simpleLott('Y', { label: 'Anna' }), simpleLott('X', { label: 'Åsa' })],
      1,
      [],
    );
    expect(standings.map((s) => s.serial)).toEqual(['Y', 'X', 'Z']); // Anna, Åsa, Örjan
  });

  it('puts lotter without a bricka for the game last', () => {
    const missingGame2 = simpleLott('M');
    missingGame2.brickor = missingGame2.brickor.filter((b) => b.game !== 2);
    const { standings } = evaluateGame([missingGame2, simpleLott('A')], 2, []);
    expect(standings.map((s) => [s.serial, s.hasBricka])).toEqual([
      ['A', true],
      ['M', false],
    ]);
  });

  it('only marks numbers called in the given game', () => {
    // numbers for game 1 are passed per game; evaluating game 2 with no calls shows 5 left
    expect(evaluateGame([simpleLott('A')], 2, []).standings[0]!.nextMissing).toBe(5);
  });
});

describe('evaluateGame bingo', () => {
  it('reports a completed row as bingo and keeps counting the other rows', () => {
    const { standings } = evaluateGame([simpleLott('A')], 1, [1, 16, 31, 46, 61, 2, 17, 32, 47]);
    expect(standings[0]).toMatchObject({ bingoRows: [0], nextMissing: 1, rowsAtNextMissing: 1 });
  });

  it('can report several bingo rows', () => {
    const { standings } = evaluateGame([simpleLott('A')], 1, [1, 16, 31, 46, 61, 2, 17, 32, 47, 62]);
    expect(standings[0]!.bingoRows).toEqual([0, 1]);
  });

  it('sorts by the next unfinished row, so a lott with bingo is not stuck on top', () => {
    const won = simpleLott('W');
    const close = shiftedLott('C');
    // W: row0 bingo, rest ≥ 4 missing. C: row0 = 1,17,31,46,61 → missing 17 (1 left).
    const { standings } = evaluateGame([won, close], 1, [1, 16, 31, 46, 61]);
    expect(standings.map((s) => [s.serial, s.nextMissing, s.bingoRows])).toEqual([
      ['C', 1, []],
      ['W', 5, [0]],
    ]);
  });
});

describe('evaluateGame numbers to watch', () => {
  it('is empty while no row is one number away', () => {
    expect(evaluateGame([simpleLott('A')], 1, [1, 16, 31]).watch).toEqual([]);
  });

  it('lists each number that would complete a row and on which lotter, most lotter first', () => {
    // A and B (simple): row0 missing 61, row1 missing 62. C (shifted I): row0 = 1,17,31,46,61 missing 61, row1 = 2,18,32,47,62 missing 18,62.
    const called = [1, 16, 17, 31, 46, 2, 32, 47];
    const { watch } = evaluateGame([simpleLott('A'), simpleLott('B'), shiftedLott('C')], 1, called);
    expect(watch).toEqual([
      { number: 61, letter: 'O', serials: ['A', 'B', 'C'] },
      { number: 62, letter: 'O', serials: ['A', 'B'] },
    ]);
  });

  it('ignores rows that already have bingo', () => {
    const { watch } = evaluateGame([simpleLott('A')], 1, [1, 16, 31, 46, 61]);
    expect(watch).toEqual([]);
  });
});
