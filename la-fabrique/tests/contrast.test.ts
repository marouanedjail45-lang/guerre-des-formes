import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');
const token = (name: string): string => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})\\b`));
  if (!m) throw new Error(`Jeton --${name} introuvable dans global.css`);
  return m[1];
};

const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// [texte, fond] : toutes les paires réellement utilisées pour du texte.
const PAIRS: [string, string][] = [
  ['encre', 'creme'],
  ['encre', 'sakura'],
  ['encre', 'calico'],
  ['encre', 'ciel'],
  ['encre', 'papier'],
  ['encre-douce', 'creme'],
  ['encre-douce', 'sakura'],
  ['encre-douce', 'papier'],
  ['creme', 'encre'],
];

describe('contraste WCAG AA (texte normal ≥ 4,5)', () => {
  it.each(PAIRS)('--%s sur --%s', (fg, bg) => {
    expect(ratio(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
  });
  it('le calcul est juste (noir sur blanc = 21)', () => {
    expect(ratio('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });
});
