import { columnOf, evaluateGame, type Column, type GameNumber, type Lott, type LottStanding, type RoomState, type WatchEntry } from '@bingo/shared';
import { buildLottPage, type LottPage } from './lottpages';

export interface ViewOptions {
  /** The display name I joined with. */
  me: string;
  /** Show only lotter whose owner is me. */
  mineOnly: boolean;
}

export interface GameView {
  game: GameNumber;
  /** Called numbers in the current game, newest first. */
  called: { number: number; letter: Column }[];
  standings: LottStanding[];
  watch: WatchEntry[];
  /** Number of shown lotter with at least one bingo row in the current game. */
  bingoCount: number;
}

const sameName = (a: string | undefined, b: string) =>
  a !== undefined && a.trim().toLocaleLowerCase('sv') === b.trim().toLocaleLowerCase('sv');

const visibleLotter = (room: RoomState, opts: ViewOptions): Lott[] =>
  opts.mineOnly ? room.lotter.filter((l) => sameName(l.owner, opts.me)) : room.lotter;

const collator = new Intl.Collator('sv');

/** Every shown lott's page for the current game, sorted by name (stable while numbers are called). */
export function buildBrickorView(room: RoomState, opts: ViewOptions): { lott: Lott; page: LottPage }[] {
  return visibleLotter(room, opts)
    .map((lott) => ({ lott, name: lott.label ?? lott.serial }))
    .sort((a, b) => collator.compare(a.name, b.name))
    .map(({ lott }) => ({ lott, page: buildLottPage(lott, room.game, room.game.currentGame) }));
}

export function buildGameView(room: RoomState, opts: ViewOptions): GameView {
  const game = room.game.currentGame;
  const called = room.game.called[game];
  const lotter = visibleLotter(room, opts);
  const { standings, watch } = evaluateGame(lotter, game, called);
  return {
    game,
    called: [...called].reverse().map((number) => ({ number, letter: columnOf(number) })),
    standings,
    watch,
    bingoCount: standings.filter((s) => s.bingoRows.length > 0).length,
  };
}

export interface NewBingo {
  serial: string;
  name: string;
  owner?: string;
  row: number;
}

/** Bingo rows in the current game that were not there in the previous state (for alerts). */
export function newBingos(prev: RoomState | undefined, next: RoomState): NewBingo[] {
  if (!prev || prev.game.currentGame !== next.game.currentGame) return [];
  const game = next.game.currentGame;
  const before = new Map(
    evaluateGame(prev.lotter, game, prev.game.called[game]).standings.map((s) => [s.serial, new Set(s.bingoRows)]),
  );
  return evaluateGame(next.lotter, game, next.game.called[game]).standings.flatMap((s) =>
    s.bingoRows
      .filter((row) => !before.get(s.serial)?.has(row))
      .map((row) => ({ serial: s.serial, name: s.name, owner: s.owner, row })),
  );
}
