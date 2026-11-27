import { describe, expect, it } from 'vitest';
import { parseNumberInput } from './input';

describe('parseNumberInput', () => {
  it.each([
    ['52', 52],
    [' 7 ', 7],
    ['g52', 52],
    ['G 52', 52],
    ['o75', 75],
  ])('accepts %j as %i', (text, expected) => {
    expect(parseNumberInput(text, [])).toEqual({ ok: true, number: expected });
  });

  it.each([
    ['', 'Skriv ett nummer'],
    ['abc', 'Skriv ett nummer 1–75'],
    ['0', 'Skriv ett nummer 1–75'],
    ['76', 'Skriv ett nummer 1–75'],
    ['B52', '52 hör till G, inte B'],
  ])('rejects %j', (text, message) => {
    expect(parseNumberInput(text, [])).toEqual({ ok: false, message });
  });

  it('rejects a number already called in this game', () => {
    expect(parseNumberInput('52', [3, 52])).toEqual({ ok: false, message: 'G 52 är redan ropat' });
  });
});
