import { GAMES, evaluateGame, type Bricka, type GameNumber, type GameState, type Lott } from '@bingo/shared';

export const GAME_TITLES: Record<GameNumber, string> = {
  1: 'Ettans bingo',
  2: 'Tvåans bingo',
  3: 'Treans bingo',
  4: 'Fyrans bingo',
  5: 'Femmans bingo',
};

export interface LottPage {
  game: GameNumber;
  title: string;
  isCurrent: boolean;
  bricka?: Bricka;
  called: ReadonlySet<number>;
  bingoRows: number[];
  /** Rows (0-based) that are exactly one number from bingo. */
  closeRows: number[];
  /** Short status: "BINGO", "BINGO ×2", "2 kvar" or "Sidan saknas". */
  status: string;
}

/** The page of a lott for one game, with that game's called numbers applied. */
export function buildLottPage(lott: Lott, game: GameState, g: GameNumber): LottPage {
  const called = game.called[g];
  const standing = evaluateGame([lott], g, called).standings[0]!;
  const bricka = lott.brickor.find((b) => b.game === g);
  const bingos = standing.bingoRows.length;
  const status = !bricka
    ? 'Sidan saknas'
    : bingos > 0
      ? `BINGO${bingos > 1 ? ` ×${bingos}` : ''}`
      : `${standing.nextMissing} kvar`;
  return {
    game: g,
    title: GAME_TITLES[g],
    isCurrent: g === game.currentGame,
    bricka,
    called: new Set(called),
    bingoRows: standing.bingoRows,
    closeRows: standing.rowMissing.flatMap((missing, r) => (missing.length === 1 ? [r] : [])),
    status,
  };
}

/** One page per game for a lott. */
export function buildLottPages(lott: Lott, game: GameState): LottPage[] {
  return GAMES.map((g) => buildLottPage(lott, game, g));
}
