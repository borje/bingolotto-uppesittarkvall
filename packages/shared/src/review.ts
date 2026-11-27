import { COLUMNS, MAX_NUMBER, type Bricka, type Column } from './lott';
import { columnOf } from './validate';

export type CellProblemKind = 'unreadable' | 'wrong-column' | 'duplicate' | 'uncertain';

/** One problem per cell, phrased for a person comparing the screen with the paper lott. */
export interface CellProblem {
  row: number;
  col: Column;
  kind: CellProblemKind;
  severity: 'error' | 'warning';
  /** The number currently in the cell, if any. */
  number?: number;
  /** The number the cell should most likely hold, when only one fits. */
  suggestion?: number;
  message: string;
}

export interface BrickaReview {
  problems: CellProblem[];
}

const rangeOf = (col: Column) => {
  const start = COLUMNS.indexOf(col) * 15 + 1;
  return Array.from({ length: 15 }, (_, i) => start + i);
};

const inColumn = (n: number, col: Column) => n >= 1 && n <= MAX_NUMBER && columnOf(n) === col;

/** Explain what is wrong on a bricka, one entry per cell, with suggestions where only one number fits. */
export function reviewBricka(bricka: Bricka): BrickaReview {
  const errors = new Map<string, CellProblem>();
  const key = (row: number, col: Column) => `${row}-${col}`;
  const correctlyPlaced = new Map<number, number[]>(); // number → rows where it stands in its own column

  bricka.rows.forEach((cells, row) =>
    cells.forEach((n, c) => {
      const col = COLUMNS[c]!;
      if (n === null) {
        errors.set(key(row, col), { row, col, kind: 'unreadable', severity: 'error', message: '' });
      } else if (!inColumn(n, col)) {
        errors.set(key(row, col), { row, col, kind: 'wrong-column', severity: 'error', number: n, message: '' });
      } else {
        correctlyPlaced.set(n, [...(correctlyPlaced.get(n) ?? []), row]);
      }
    }),
  );

  for (const [n, rows] of correctlyPlaced)
    if (rows.length > 1)
      for (const row of rows)
        errors.set(key(row, columnOf(n)), { row, col: columnOf(n), kind: 'duplicate', severity: 'error', number: n, message: '' });

  // Per column: which numbers are missing, and which cells are wrong
  for (const col of COLUMNS) {
    const missing = rangeOf(col).filter((n) => !correctlyPlaced.has(n));
    const wrong = [...errors.values()].filter((p) => p.col === col);
    for (const p of wrong) {
      const where = `Rad ${p.row + 1}, ${col}: `;
      let what: string;
      if (p.kind === 'unreadable') what = 'kunde inte läsas';
      else if (p.kind === 'wrong-column')
        what = p.number! >= 1 && p.number! <= MAX_NUMBER ? `${p.number} hör till kolumn ${columnOf(p.number!)}` : `${p.number} finns inte (1–75)`;
      else {
        const others = correctlyPlaced.get(p.number!)!.filter((r) => r !== p.row).map((r) => r + 1);
        what = `${p.number} står också på rad ${others.join(', ')}`;
      }

      let hint = '';
      const singleNonDuplicate = wrong.length === 1 && p.kind !== 'duplicate';
      const duplicatePair = wrong.every((w) => w.kind === 'duplicate' && w.number === p.number);
      if (missing.length === 1 && singleNonDuplicate) {
        p.suggestion = missing[0];
        hint = ` – troligen ${missing[0]}`;
      } else if (missing.length === 1 && duplicatePair) {
        hint = ` – en av dem ska troligen vara ${missing[0]}`;
      } else if (missing.length > 0) {
        hint = ` – saknas i kolumnen: ${missing.join(', ')}`;
      }
      p.message = where + what + hint;
    }
  }

  const warnings: CellProblem[] = (bricka.uncertain ?? [])
    .filter((u) => !errors.has(key(u.row, u.col)))
    .map((u) => {
      const n = bricka.rows[u.row]![COLUMNS.indexOf(u.col)]!;
      return { row: u.row, col: u.col, kind: 'uncertain', severity: 'warning', number: n, message: `Rad ${u.row + 1}, ${u.col}: ${n} – osäker avläsning, jämför med lotten` };
    });

  const problems = [...errors.values(), ...warnings]
    .map((p) => (p.suggestion === undefined ? withoutUndefined(p) : p))
    .sort((a, b) => a.row - b.row || COLUMNS.indexOf(a.col) - COLUMNS.indexOf(b.col));
  return { problems };
}

function withoutUndefined(p: CellProblem): CellProblem {
  const { suggestion: _s, ...rest } = p;
  return rest;
}
