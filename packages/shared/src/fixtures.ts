import type { Bricka, GameNumber, Lott, LotterFile, Row } from './lott';

/** A valid bricka: row r holds r+1, r+16, r+31, r+46, r+61. */
export function simpleBricka(game: GameNumber): Bricka {
  return {
    game,
    rows: Array.from({ length: 15 }, (_, r) => [r + 1, r + 16, r + 31, r + 46, r + 61] as Row),
  };
}

export function simpleLott(serial: string, extra: Partial<Lott> = {}): Lott {
  return { serial, brickor: [1, 2, 3, 4, 5].map((g) => simpleBricka(g as GameNumber)), ...extra };
}

export function fileOf(...lotter: Lott[]): LotterFile {
  return { schemaVersion: 1, lotter };
}
