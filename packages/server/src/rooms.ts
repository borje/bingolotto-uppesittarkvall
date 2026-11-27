import { randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  GAMES,
  MAX_NUMBER,
  ROOM_CODE_ALPHABET,
  columnOf,
  type GameNumber,
  ROOM_CODE_LENGTH,
  hasErrors,
  normalizeRoomCode,
  parseLotterFile,
  type Lott,
  type GameState,
  type RoomState,
} from '@bingo/shared';

export interface RoomServiceOptions {
  dataDir: string;
  retentionDays: number;
  now?: () => number;
}

/** What is stored on disk per room. */
interface StoredRoom extends RoomState {
  createdAt: number;
  lastActivity: number;
}

function randomCode(): string {
  return Array.from({ length: ROOM_CODE_LENGTH }, () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)]).join('');
}

function emptyGame(): GameState {
  return { currentGame: 1, called: { 1: [], 2: [], 3: [], 4: [], 5: [] } };
}

/** A request that breaks a room rule; the message is shown to the user. */
export class RoomError extends Error {}
export class RoomNotFoundError extends RoomError {
  constructor(code: string) {
    super(`Rummet ${code} finns inte`);
  }
}

function assertGame(game: number): asserts game is GameNumber {
  if (!GAMES.includes(game as GameNumber)) throw new RoomError('Spel måste vara 1–5');
}

const toState = ({ code, game, lotter }: StoredRoom): RoomState => ({ code, game, lotter });

export class RoomService {
  private readonly cache = new Map<string, StoredRoom>();
  private readonly now: () => number;

  constructor(private readonly opts: RoomServiceOptions) {
    this.now = opts.now ?? Date.now;
    mkdirSync(opts.dataDir, { recursive: true });
  }

  create(): RoomState {
    let code = randomCode();
    while (this.load(code)) code = randomCode();
    const t = this.now();
    const room: StoredRoom = { code, game: emptyGame(), lotter: [], createdAt: t, lastActivity: t };
    this.save(room);
    return toState(room);
  }

  get(code: string): RoomState | undefined {
    const room = this.load(normalizeRoomCode(code));
    return room && toState(room);
  }

  callNumber(code: string, game: GameNumber, number: number): RoomState {
    return this.update(code, (room) => {
      assertGame(game);
      if (!Number.isInteger(number) || number < 1 || number > MAX_NUMBER)
        throw new RoomError('Numret måste vara 1–75');
      if (room.game.called[game].includes(number))
        throw new RoomError(`${columnOf(number)} ${number} är redan ropat i spel ${game}`);
      room.game.called[game].push(number);
    });
  }

  uncallNumber(code: string, game: GameNumber, number: number): RoomState {
    return this.update(code, (room) => {
      assertGame(game);
      room.game.called[game] = room.game.called[game].filter((n) => n !== number);
    });
  }

  /** Clear the called numbers of one game, or of every game when no game is given. */
  resetCalled(code: string, game?: GameNumber): RoomState {
    return this.update(code, (room) => {
      if (game === undefined) {
        for (const g of GAMES) room.game.called[g] = [];
        return;
      }
      assertGame(game);
      room.game.called[game] = [];
    });
  }

  setGame(code: string, game: GameNumber): RoomState {
    return this.update(code, (room) => {
      assertGame(game);
      room.game.currentGame = game;
    });
  }

  /**
   * Add lotter, replacing any with the same serial. All-or-nothing: rejected if any lott has errors.
   * `replaces` is the serial of a lott being edited (exactly one lott given): if the edit changed the
   * serial, the old lott is removed and the edited one takes its place in the list.
   */
  upsertLotter(code: string, lotter: Lott[], replaces?: string): RoomState {
    return this.update(code, (room) => {
      if (replaces !== undefined && lotter.length !== 1) throw new RoomError('Bara en lott i taget kan redigeras');
      const parsed = parseLotterFile({ schemaVersion: 1, lotter });
      if (!parsed.ok || hasErrors(parsed.issues)) {
        const errors = parsed.issues.filter((i) => i.severity === 'error');
        const more = errors.length > 3 ? ` (+${errors.length - 3} fel till)` : '';
        throw new RoomError(errors.slice(0, 3).map((i) => i.message).join('; ') + more);
      }
      const edited = parsed.file.lotter[0];
      if (replaces !== undefined && edited && edited.serial !== replaces) {
        const old = room.lotter.findIndex((l) => l.serial === replaces);
        const clash = room.lotter.some((l) => l.serial === edited.serial);
        if (old >= 0 && !clash) room.lotter[old] = edited;
        else if (old >= 0) room.lotter.splice(old, 1);
      }
      for (const lott of parsed.file.lotter) {
        const index = room.lotter.findIndex((l) => l.serial === lott.serial);
        if (index >= 0) room.lotter[index] = lott;
        else room.lotter.push(lott);
      }
    });
  }

  deleteLott(code: string, serial: string): RoomState {
    return this.update(code, (room) => {
      room.lotter = room.lotter.filter((l) => l.serial !== serial);
    });
  }

  /** Delete rooms without activity for longer than the retention period. Returns the deleted codes. */
  purgeExpired(): string[] {
    const limit = this.now() - this.opts.retentionDays * 24 * 60 * 60 * 1000;
    const deleted: string[] = [];
    for (const name of readdirSync(this.opts.dataDir)) {
      if (!name.endsWith('.json')) continue;
      const code = name.slice(0, -'.json'.length);
      const room = this.load(code);
      if (room && room.lastActivity < limit) {
        rmSync(this.file(code), { force: true });
        this.cache.delete(code);
        deleted.push(code);
      }
    }
    return deleted;
  }

  /** Apply a change to a room and persist it. The change may throw RoomError to reject it. */
  private update(code: string, change: (room: StoredRoom) => void): RoomState {
    const normalized = normalizeRoomCode(code);
    const room = this.load(normalized);
    if (!room) throw new RoomNotFoundError(normalized);
    const draft: StoredRoom = structuredClone(room);
    change(draft);
    draft.lastActivity = this.now();
    this.save(draft);
    return toState(draft);
  }

  private file(code: string): string {
    return join(this.opts.dataDir, `${code}.json`);
  }

  private load(code: string): StoredRoom | undefined {
    if (!/^[A-Z0-9]+$/.test(code)) return undefined;
    const cached = this.cache.get(code);
    if (cached) return cached;
    if (!existsSync(this.file(code))) return undefined;
    const room = JSON.parse(readFileSync(this.file(code), 'utf8')) as StoredRoom;
    this.cache.set(code, room);
    return room;
  }

  private save(room: StoredRoom): void {
    this.cache.set(room.code, room);
    const tmp = `${this.file(room.code)}.tmp`;
    writeFileSync(tmp, JSON.stringify(room));
    renameSync(tmp, this.file(room.code));
  }
}
