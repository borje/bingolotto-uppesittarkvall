import { COLUMNS, parseLotterFile, validateLott, type Cell, type Column, type GameNumber, type Issue, type Lott } from '@bingo/shared';

export type ReadResult = { ok: true; lotter: Lott[]; issues: Issue[] } | { ok: false; message: string };

function stripFence(text: string): string {
  const fenced = /^\s*```[a-zA-Z]*\s*\n([\s\S]*?)\n\s*```\s*$/.exec(text);
  return fenced ? fenced[1]! : text;
}

/** Read pasted/uploaded lotter (file format, bare list or single lott) and apply a default owner. */
export function readLotterText(text: string, defaultOwner: string): ReadResult {
  let data: unknown;
  try {
    data = JSON.parse(stripFence(text));
  } catch {
    return { ok: false, message: 'Texten är inte giltig JSON' };
  }
  if (Array.isArray(data)) data = { schemaVersion: 1, lotter: data };
  else if (typeof data === 'object' && data !== null && 'serial' in data) data = { schemaVersion: 1, lotter: [data] };

  const parsed = parseLotterFile(data);
  if (!parsed.ok) return { ok: false, message: parsed.issues[0]!.message };
  const owner = defaultOwner.trim();
  const lotter = parsed.file.lotter.map((l) => (l.owner || !owner ? l : { ...l, owner }));
  return { ok: true, lotter, issues: parsed.issues };
}

/** Copy of the lott with one cell set; the cell is no longer marked uncertain. */
export function setCell(lott: Lott, game: GameNumber, row: number, col: Column, value: Cell): Lott {
  const c = COLUMNS.indexOf(col);
  return {
    ...lott,
    brickor: lott.brickor.map((b) => {
      if (b.game !== game) return b;
      const rows = b.rows.map((r, i) => (i === row ? (r.map((v, j) => (j === c ? value : v)) as typeof r) : r));
      const uncertain = b.uncertain?.filter((u) => !(u.row === row && u.col === col));
      return { ...b, rows, ...(uncertain ? { uncertain } : {}) };
    }),
  };
}

export const issuesFor = (lotter: Lott[]): Issue[] => lotter.flatMap(validateLott);
