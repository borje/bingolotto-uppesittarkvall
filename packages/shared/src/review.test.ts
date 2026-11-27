import { describe, expect, it } from 'vitest';
import { reviewBricka } from './review';
import { simpleBricka } from './fixtures';
import type { Bricka } from './lott';

// simpleBricka: row index r holds r+1, r+16, r+31, r+46, r+61. Messages use 1-based row numbers like the grid.

function brickaWith(...changes: [row: number, colIndex: number, value: number | null][]): Bricka {
  const b = simpleBricka(1);
  for (const [r, c, v] of changes) b.rows[r]![c] = v;
  return b;
}

describe('reviewBricka', () => {
  it('finds nothing on a correct bricka', () => {
    expect(reviewBricka(simpleBricka(1)).problems).toEqual([]);
  });

  it('reports an unreadable cell once, even if it is also marked uncertain, and suggests the only missing number', () => {
    const b = brickaWith([14, 4, null]);
    b.uncertain = [{ row: 14, col: 'O' }];
    expect(reviewBricka(b).problems).toEqual([
      { row: 14, col: 'O', kind: 'unreadable', severity: 'error', suggestion: 75, message: 'Rad 15, O: kunde inte läsas – troligen 75' },
    ]);
  });

  it('blames only the number in the wrong column, not the correct copy elsewhere', () => {
    // row 3 B normally 3; 20 belongs in I where it already stands on row 5
    expect(reviewBricka(brickaWith([2, 0, 20])).problems).toEqual([
      { row: 2, col: 'B', kind: 'wrong-column', severity: 'error', number: 20, suggestion: 3, message: 'Rad 3, B: 20 hör till kolumn I – troligen 3' },
    ]);
  });

  it('explains a number outside 1–75', () => {
    expect(reviewBricka(brickaWith([0, 4, 76])).problems).toEqual([
      { row: 0, col: 'O', kind: 'wrong-column', severity: 'error', number: 76, suggestion: 61, message: 'Rad 1, O: 76 finns inte (1–75) – troligen 61' },
    ]);
  });

  it('marks both copies of a duplicate and says one of them is probably the missing number', () => {
    // row 2 B normally 2; set it to 1 (also on row 1)
    expect(reviewBricka(brickaWith([1, 0, 1])).problems).toEqual([
      { row: 0, col: 'B', kind: 'duplicate', severity: 'error', number: 1, message: 'Rad 1, B: 1 står också på rad 2 – en av dem ska troligen vara 2' },
      { row: 1, col: 'B', kind: 'duplicate', severity: 'error', number: 1, message: 'Rad 2, B: 1 står också på rad 1 – en av dem ska troligen vara 2' },
    ]);
  });

  it('lists the candidates when a column has several unreadable cells', () => {
    const review = reviewBricka(brickaWith([0, 0, null], [1, 0, null]));
    expect(review.problems.map((p) => p.message)).toEqual([
      'Rad 1, B: kunde inte läsas – saknas i kolumnen: 1, 2',
      'Rad 2, B: kunde inte läsas – saknas i kolumnen: 1, 2',
    ]);
  });

  it('reports uncertain readings as warnings', () => {
    const b = simpleBricka(1);
    b.uncertain = [{ row: 4, col: 'N' }];
    expect(reviewBricka(b).problems).toEqual([
      { row: 4, col: 'N', kind: 'uncertain', severity: 'warning', number: 35, message: 'Rad 5, N: 35 – osäker avläsning, jämför med lotten' },
    ]);
  });

  it('sorts problems by row, then column', () => {
    const b = brickaWith([9, 3, null], [2, 0, null]);
    b.uncertain = [{ row: 2, col: 'O' }];
    expect(reviewBricka(b).problems.map((p) => [p.row, p.col])).toEqual([
      [2, 'B'],
      [2, 'O'],
      [9, 'G'],
    ]);
  });
});
