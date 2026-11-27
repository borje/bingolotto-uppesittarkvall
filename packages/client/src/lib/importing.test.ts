import { describe, expect, it } from 'vitest';
import { fileOf, simpleLott } from '@bingo/shared/fixtures';
import { readLotterText, setCell } from './importing';

const json = (v: unknown) => JSON.stringify(v);

describe('readLotterText', () => {
  it('reads a lotter file', () => {
    const result = readLotterText(json(fileOf(simpleLott('A'))), '');
    expect(result.ok && result.lotter.map((l) => l.serial)).toEqual(['A']);
  });

  it('accepts LLM output wrapped in a markdown code fence, a bare list, or a single lott', () => {
    for (const text of [
      '```json\n' + json(fileOf(simpleLott('A'))) + '\n```',
      json([simpleLott('A')]),
      json(simpleLott('A')),
    ]) {
      const result = readLotterText(text, '');
      expect(result.ok && result.lotter.map((l) => l.serial)).toEqual(['A']);
    }
  });

  it('sets the default owner on lotter without one, keeping existing owners', () => {
    const result = readLotterText(json([simpleLott('A'), simpleLott('B', { owner: 'Erik' })]), 'Anna');
    expect(result.ok && result.lotter.map((l) => l.owner)).toEqual(['Anna', 'Erik']);
  });

  it('explains invalid JSON', () => {
    expect(readLotterText('{oops', '')).toEqual({ ok: false, message: 'Texten är inte giltig JSON' });
  });

  it('explains structural problems', () => {
    expect(readLotterText(json({ schemaVersion: 1, lotter: [{}] }), '')).toEqual({
      ok: false,
      message: 'Lott 1: serie-/lottnummer saknas',
    });
  });

  it('returns lotter with content issues so they can be fixed in the review', () => {
    const lott = simpleLott('A');
    lott.brickor[0]!.rows[0]![0] = null;
    const result = readLotterText(json([lott]), '');
    expect(result.ok && result.issues.map((i) => i.code)).toEqual(['unreadable-cell']);
  });
});

describe('setCell', () => {
  it('returns a copy of the lott with one cell changed and that cell no longer uncertain', () => {
    const lott = simpleLott('A');
    lott.brickor[0]!.uncertain = [{ row: 0, col: 'B' }, { row: 1, col: 'I' }];
    const changed = setCell(lott, 1, 0, 'B', 9);
    expect(changed.brickor[0]!.rows[0]).toEqual([9, 16, 31, 46, 61]);
    expect(changed.brickor[0]!.uncertain).toEqual([{ row: 1, col: 'I' }]);
    expect(lott.brickor[0]!.rows[0]![0]).toBe(1);
  });
});
