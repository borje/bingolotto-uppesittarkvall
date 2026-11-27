import type { Column, GameNumber, Lott } from './lott';
import { columnOf } from './validate';

export interface LottStanding {
  serial: string;
  /** Display name: label, or the serial when there is none. */
  name: string;
  owner?: string;
  multiplier?: 1 | 2 | 3;
  hasBricka: boolean;
  /** Row indexes (0-based) where all 5 numbers have been called. */
  bingoRows: number[];
  /** Fewest numbers missing on any row that is not yet bingo; null if no bricka or every row is done. */
  nextMissing: number | null;
  /** How many unfinished rows have exactly `nextMissing` numbers left. */
  rowsAtNextMissing: number;
  /** For each row (0-based), the numbers on it that have not been called yet. Empty if no bricka. */
  rowMissing: number[][];
}

export interface WatchEntry {
  number: number;
  letter: Column;
  /** Lotter where this number would complete a row. */
  serials: string[];
}

export interface GameEvaluation {
  standings: LottStanding[];
  /** Numbers that would give bingo right now, most lotter first. */
  watch: WatchEntry[];
}

const collator = new Intl.Collator('sv');

function standingFor(lott: Lott, game: GameNumber, called: ReadonlySet<number>): LottStanding {
  const base = {
    serial: lott.serial,
    name: lott.label ?? lott.serial,
    owner: lott.owner,
    multiplier: lott.multiplier,
  };
  const bricka = lott.brickor.find((b) => b.game === game);
  if (!bricka)
    return { ...base, hasBricka: false, bingoRows: [], nextMissing: null, rowsAtNextMissing: 0, rowMissing: [] };

  const rowMissing = bricka.rows.map((row) => row.filter((n): n is number => n !== null && !called.has(n)));
  const bingoRows: number[] = [];
  let nextMissing: number | null = null;
  let rowsAtNextMissing = 0;
  rowMissing.forEach((missing, r) => {
    if (missing.length === 0 && bricka.rows[r]!.every((n) => n !== null)) {
      bingoRows.push(r);
      return;
    }
    if (nextMissing === null || missing.length < nextMissing) {
      nextMissing = missing.length;
      rowsAtNextMissing = 1;
    } else if (missing.length === nextMissing) {
      rowsAtNextMissing++;
    }
  });
  return { ...base, hasBricka: true, bingoRows, nextMissing, rowsAtNextMissing, rowMissing };
}

function compareStandings(a: LottStanding, b: LottStanding): number {
  const da = a.nextMissing ?? Infinity;
  const db = b.nextMissing ?? Infinity;
  if (da !== db) return da - db;
  if (a.rowsAtNextMissing !== b.rowsAtNextMissing) return b.rowsAtNextMissing - a.rowsAtNextMissing;
  return collator.compare(a.name, b.name);
}

/** Evaluate all lotter for one game given the numbers called in that game. */
export function evaluateGame(lotter: readonly Lott[], game: GameNumber, called: readonly number[]): GameEvaluation {
  const calledSet = new Set(called);
  const standings = lotter.map((l) => standingFor(l, game, calledSet));
  const withBricka = standings.filter((s) => s.hasBricka).sort(compareStandings);
  const without = standings.filter((s) => !s.hasBricka).sort((a, b) => collator.compare(a.name, b.name));
  return { standings: [...withBricka, ...without], watch: numbersToWatch(withBricka) };
}

function numbersToWatch(standings: LottStanding[]): WatchEntry[] {
  const byNumber = new Map<number, string[]>();
  for (const s of standings)
    for (const missing of s.rowMissing)
      if (missing.length === 1) byNumber.set(missing[0]!, [...(byNumber.get(missing[0]!) ?? []), s.serial]);
  return [...byNumber]
    .map(([number, serials]) => ({ number, letter: columnOf(number), serials: serials.sort(collator.compare) }))
    .sort((a, b) => b.serials.length - a.serials.length || a.number - b.number);
}
