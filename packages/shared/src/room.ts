import type { GameNumber, Lott } from './lott';

/** Game state of a room: current game and the called numbers per game, in calling order. */
export interface GameState {
  currentGame: GameNumber;
  called: Record<GameNumber, number[]>;
}

export interface RoomState {
  code: string;
  game: GameState;
  lotter: Lott[];
}

/** Messages from client to server over the WebSocket. */
export type ClientMessage =
  | { type: 'call'; game: GameNumber; number: number }
  | { type: 'uncall'; game: GameNumber; number: number }
  | { type: 'setGame'; game: GameNumber }
  /** Clear called numbers in one game, or in all games when `game` is omitted. */
  | { type: 'resetCalled'; game?: GameNumber }
  /** `replaces`: serial of the lott being edited, so a changed serial moves it instead of adding a copy. */
  | { type: 'upsertLotter'; lotter: Lott[]; replaces?: string }
  | { type: 'deleteLott'; serial: string };

/** Messages from server to client. `state` is sent on connect and whenever lotter change; `game` when only game state changes. */
export type ServerMessage =
  | { type: 'state'; room: RoomState }
  | { type: 'game'; game: GameState }
  | { type: 'error'; message: string };

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;

export function normalizeRoomCode(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}
