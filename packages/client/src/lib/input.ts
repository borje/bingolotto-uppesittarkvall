import { MAX_NUMBER, columnOf } from '@bingo/shared';

export type NumberInput = { ok: true; number: number } | { ok: false; message: string };

/** Parse what the user typed for a called number: "52", "G52" or "g 52". */
export function parseNumberInput(text: string, calledInGame: readonly number[]): NumberInput {
  const trimmed = text.trim().toUpperCase();
  if (trimmed === '') return { ok: false, message: 'Skriv ett nummer' };
  const match = /^([BINGO])?\s*(\d{1,2})$/.exec(trimmed);
  const number = match ? Number(match[2]) : NaN;
  if (!match || number < 1 || number > MAX_NUMBER) return { ok: false, message: 'Skriv ett nummer 1–75' };
  const letter = columnOf(number);
  if (match[1] && match[1] !== letter) return { ok: false, message: `${number} hör till ${letter}, inte ${match[1]}` };
  if (calledInGame.includes(number)) return { ok: false, message: `${letter} ${number} är redan ropat` };
  return { ok: true, number };
}
