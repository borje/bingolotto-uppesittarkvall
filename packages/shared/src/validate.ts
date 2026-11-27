import {
  COLUMNS,
  GAMES,
  MAX_NUMBER,
  ROWS_PER_BRICKA,
  type Bricka,
  type Column,
  type GameNumber,
  type Lott,
  type LotterFile,
} from './lott';

export type IssueCode =
  | 'invalid-structure'
  | 'out-of-range'
  | 'duplicate-number'
  | 'missing-number'
  | 'unreadable-cell'
  | 'uncertain-cell'
  | 'duplicate-game'
  | 'duplicate-serial';

export interface Issue {
  severity: 'error' | 'warning';
  code: IssueCode;
  message: string;
  serial?: string;
  game?: GameNumber;
  row?: number;
  col?: Column;
  number?: number;
}

/** Column letter a number belongs to (B 1–15 … O 61–75). */
export function columnOf(n: number): Column {
  return COLUMNS[Math.floor((n - 1) / 15)]!;
}

export function hasErrors(issues: Issue[]): boolean {
  return issues.some((i) => i.severity === 'error');
}

const cellName = (row: number, col: Column) => `rad ${row + 1}, kolumn ${col}`;

function validateBricka(serial: string, bricka: Bricka): Issue[] {
  const issues: Issue[] = [];
  const { game } = bricka;
  const at = (row: number, col: Column) => ({ serial, game, row, col });
  const positions = new Map<number, { row: number; col: Column }[]>();
  let nullCells = 0;

  bricka.rows.forEach((cells, row) =>
    cells.forEach((n, c) => {
      const col = COLUMNS[c]!;
      if (n === null) {
        nullCells++;
        issues.push({ severity: 'error', code: 'unreadable-cell', ...at(row, col), message: `Spel ${game}, ${cellName(row, col)}: oläslig ruta` });
        return;
      }
      if (n < 1 || n > MAX_NUMBER || columnOf(n) !== col) {
        issues.push({ severity: 'error', code: 'out-of-range', ...at(row, col), number: n, message: `Spel ${game}, ${cellName(row, col)}: ${n} hör inte hemma i kolumn ${col}` });
      }
      positions.set(n, [...(positions.get(n) ?? []), { row, col }]);
    }),
  );

  for (const [n, places] of [...positions].sort(([a], [b]) => a - b)) {
    if (places.length < 2) continue;
    for (const p of places)
      issues.push({ severity: 'error', code: 'duplicate-number', ...at(p.row, p.col), number: n, message: `Spel ${game}, ${cellName(p.row, p.col)}: ${n} förekommer flera gånger` });
  }

  if (nullCells === 0) {
    for (let n = 1; n <= MAX_NUMBER; n++)
      if (!positions.has(n))
        issues.push({ severity: 'error', code: 'missing-number', serial, game, number: n, message: `Spel ${game}: ${n} saknas på brickan` });
  }

  for (const u of bricka.uncertain ?? [])
    issues.push({ severity: 'warning', code: 'uncertain-cell', ...at(u.row, u.col), message: `Spel ${game}, ${cellName(u.row, u.col)}: osäker avläsning – kontrollera` });

  return issues;
}

/** All content issues for one lott (structure is assumed valid). */
export function validateLott(lott: Lott): Issue[] {
  const issues: Issue[] = [];
  const seenGames = new Set<number>();
  for (const b of lott.brickor) {
    if (seenGames.has(b.game))
      issues.push({ severity: 'error', code: 'duplicate-game', serial: lott.serial, game: b.game, message: `Lott ${lott.serial}: spel ${b.game} finns två gånger` });
    seenGames.add(b.game);
    issues.push(...validateBricka(lott.serial, b));
  }
  return issues;
}

function validateFile(file: LotterFile): Issue[] {
  const issues: Issue[] = [];
  const serials = new Set<string>();
  for (const lott of file.lotter) {
    if (serials.has(lott.serial))
      issues.push({ severity: 'error', code: 'duplicate-serial', serial: lott.serial, message: `Lott ${lott.serial} finns två gånger i filen` });
    serials.add(lott.serial);
    issues.push(...validateLott(lott));
  }
  return issues;
}

export type ParseResult =
  | { ok: true; file: LotterFile; issues: Issue[] }
  | { ok: false; issues: Issue[] };

class StructureError extends Error {}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function fail(message: string): never {
  throw new StructureError(message);
}

function readBricka(raw: unknown, where: string): Bricka {
  if (!isObject(raw)) fail(`${where}: brickan är inte ett objekt`);
  const game = raw.game;
  if (!GAMES.includes(game as never)) fail(`${where}: spel måste vara 1–5`);
  const rows = raw.rows;
  if (!Array.isArray(rows) || rows.length !== ROWS_PER_BRICKA)
    fail(`${where}, spel ${game}: brickan måste ha ${ROWS_PER_BRICKA} rader`);
  rows.forEach((row, r) => {
    if (!Array.isArray(row) || row.length !== COLUMNS.length)
      fail(`${where}, spel ${game}, rad ${r + 1}: raden måste ha 5 rutor`);
    row.forEach((cell) => {
      if (cell !== null && !Number.isInteger(cell))
        fail(`${where}, spel ${game}, rad ${r + 1}: rutor måste vara heltal eller null`);
    });
  });
  if (raw.uncertain !== undefined) {
    const ok =
      Array.isArray(raw.uncertain) &&
      raw.uncertain.every(
        (u) =>
          isObject(u) &&
          Number.isInteger(u.row) &&
          (u.row as number) >= 0 &&
          (u.row as number) < ROWS_PER_BRICKA &&
          COLUMNS.includes(u.col as Column),
      );
    if (!ok) fail(`${where}, spel ${game}: ogiltig lista med osäkra rutor`);
  }
  return raw as unknown as Bricka;
}

function readLott(raw: unknown, index: number): Lott {
  const where = `Lott ${index + 1}`;
  if (!isObject(raw)) fail(`${where}: lotten är inte ett objekt`);
  if (typeof raw.serial !== 'string' || raw.serial.trim() === '')
    fail(`${where}: serie-/lottnummer saknas`);
  if (!Array.isArray(raw.brickor)) fail(`${where}: brickor saknas`);
  raw.brickor.forEach((b) => readBricka(b, `Lott ${raw.serial}`));
  return raw as unknown as Lott;
}

function readFile(input: unknown): LotterFile {
  if (!isObject(input)) fail('Filen är inte ett JSON-objekt');
  if (input.schemaVersion !== 1) fail('Okänd schemaVersion (förväntade 1)');
  if (!Array.isArray(input.lotter)) fail('Fältet "lotter" saknas');
  input.lotter.forEach(readLott);
  return input as unknown as LotterFile;
}

export function parseLotterFile(input: unknown): ParseResult {
  try {
    const file = readFile(input);
    return { ok: true, file, issues: validateFile(file) };
  } catch (e) {
    if (!(e instanceof StructureError)) throw e;
    return { ok: false, issues: [{ severity: 'error', code: 'invalid-structure', message: e.message }] };
  }
}
