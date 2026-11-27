export const COLUMNS = ['B', 'I', 'N', 'G', 'O'] as const;
export type Column = (typeof COLUMNS)[number];

export const GAMES = [1, 2, 3, 4, 5] as const;
export type GameNumber = (typeof GAMES)[number];

export const ROWS_PER_BRICKA = 15;
export const MAX_NUMBER = 75;

export type Cell = number | null;
export type Row = [Cell, Cell, Cell, Cell, Cell];

export interface CellRef {
  row: number;
  col: Column;
}

export interface Bricka {
  game: GameNumber;
  rows: Row[];
  uncertain?: CellRef[];
}

export interface Lott {
  serial: string;
  label?: string;
  owner?: string;
  multiplier?: 1 | 2 | 3;
  brickor: Bricka[];
}

export interface LotterFile {
  schemaVersion: 1;
  lotter: Lott[];
}
