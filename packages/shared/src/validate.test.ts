import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseLotterFile } from './validate';

const example = JSON.parse(
  readFileSync(new URL('../../../extraction/example-lotter.json', import.meta.url), 'utf8'),
);

describe('parseLotterFile', () => {
  it('accepts the example file with no issues', () => {
    const result = parseLotterFile(example);
    expect(result.ok).toBe(true);
    expect(result.issues).toEqual([]);
    if (result.ok) expect(result.file.lotter).toHaveLength(10);
  });
});

describe('parseLotterFile structure', () => {
  it.each([
    ['not an object', 'hello'],
    ['missing lotter', { schemaVersion: 1 }],
    ['wrong schemaVersion', { schemaVersion: 2, lotter: [] }],
    ['lott without serial', { schemaVersion: 1, lotter: [{ brickor: [] }] }],
    ['bricka with 14 rows', { schemaVersion: 1, lotter: [{ serial: 'A', brickor: [{ game: 1, rows: Array(14).fill([1, 16, 31, 46, 61]) }] }] }],
    ['game 6', { schemaVersion: 1, lotter: [{ serial: 'A', brickor: [{ game: 6, rows: [] }] }] }],
    ['row with 4 cells', { schemaVersion: 1, lotter: [{ serial: 'A', brickor: [{ game: 1, rows: Array(15).fill([1, 16, 31, 46]) }] }] }],
    ['uncertain cell outside the grid', { schemaVersion: 1, lotter: [{ serial: 'A', brickor: [{ game: 1, rows: Array(15).fill([1, 16, 31, 46, 61]), uncertain: [{ row: 15, col: 'B' }] }] }] }],
    ['cell that is text', { schemaVersion: 1, lotter: [{ serial: 'A', brickor: [{ game: 1, rows: Array(15).fill(['1', 16, 31, 46, 61]) }] }] }],
  ])('rejects %s', (_name, input) => {
    const result = parseLotterFile(input);
    expect(result.ok).toBe(false);
    expect(result.issues[0]).toMatchObject({ severity: 'error', code: 'invalid-structure' });
  });
});

import { fileOf, simpleLott } from './fixtures';

describe('parseLotterFile content rules', () => {
  function withCell(row: number, colIndex: number, value: number | null) {
    const lott = simpleLott('S1');
    lott.brickor[0]!.rows[row]![colIndex] = value;
    return fileOf(lott);
  }

  it('reports a number in the wrong column, located to the cell', () => {
    // row index 2, column B normally holds 3; put 20 (an I-number) there.
    const result = parseLotterFile(withCell(2, 0, 20));
    expect(result.issues).toContainEqual(
      expect.objectContaining({ severity: 'error', code: 'out-of-range', serial: 'S1', game: 1, row: 2, col: 'B', number: 20 }),
    );
  });

  it('reports duplicated numbers at every cell where they appear and the missing number', () => {
    // row index 0 B = 1; set row index 1 B (normally 2) to 1.
    const result = parseLotterFile(withCell(1, 0, 1));
    const dupes = result.issues.filter((i) => i.code === 'duplicate-number');
    expect(dupes.map((i) => [i.row, i.col])).toEqual([[0, 'B'], [1, 'B']]);
    expect(result.issues).toContainEqual(
      expect.objectContaining({ severity: 'error', code: 'missing-number', serial: 'S1', game: 1, number: 2 }),
    );
  });

  it('reports a null cell as unreadable', () => {
    const result = parseLotterFile(withCell(14, 4, null));
    expect(result.issues).toContainEqual(
      expect.objectContaining({ severity: 'error', code: 'unreadable-cell', serial: 'S1', game: 1, row: 14, col: 'O' }),
    );
    // the missing 75 is implied by the null cell and should not be reported twice
    expect(result.issues.filter((i) => i.code === 'missing-number')).toEqual([]);
  });

  it('reports uncertain cells as warnings only', () => {
    const lott = simpleLott('S1');
    lott.brickor[1]!.uncertain = [{ row: 4, col: 'N' }];
    const result = parseLotterFile(fileOf(lott));
    expect(result.ok).toBe(true);
    expect(result.issues).toEqual([
      expect.objectContaining({ severity: 'warning', code: 'uncertain-cell', serial: 'S1', game: 2, row: 4, col: 'N' }),
    ]);
  });

  it('reports two brickor for the same game in one lott', () => {
    const lott = simpleLott('S1');
    lott.brickor[1]!.game = 1;
    const result = parseLotterFile(fileOf(lott));
    expect(result.issues).toContainEqual(expect.objectContaining({ severity: 'error', code: 'duplicate-game', serial: 'S1', game: 1 }));
  });

  it('reports the same serial twice in one file', () => {
    const result = parseLotterFile(fileOf(simpleLott('S1'), simpleLott('S1')));
    expect(result.issues).toContainEqual(expect.objectContaining({ severity: 'error', code: 'duplicate-serial', serial: 'S1' }));
  });

  it('accepts a lott with missing games', () => {
    const lott = simpleLott('S1');
    lott.brickor = lott.brickor.filter((b) => b.game !== 3);
    expect(parseLotterFile(fileOf(lott)).issues).toEqual([]);
  });
});
