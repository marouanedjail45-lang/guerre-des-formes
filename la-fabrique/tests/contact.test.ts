import { describe, it, expect } from 'vitest';
import { isFilled, telHref } from '../src/lib/contact';

describe('coordonnées', () => {
  it('une valeur TODO_GERANT est considérée comme absente', () => {
    expect(isFilled('TODO_GERANT')).toBe(false);
    expect(isFilled('TODO_GERANT: numéro')).toBe(false);
    expect(isFilled('')).toBe(false);
    expect(isFilled(undefined)).toBe(false);
    expect(isFilled('04 77 00 00 00')).toBe(true);
  });
  it('lien tel: au format international', () => {
    expect(telHref('04 77 12 34 56')).toBe('tel:+33477123456');
    expect(telHref('+33 4 77 12 34 56')).toBe('tel:+33477123456');
  });
});
