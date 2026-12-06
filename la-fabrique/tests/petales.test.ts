import { describe, it, expect } from 'vitest';
import { petalSpecs, MAX_PETALS } from '../src/scripts/petales';

describe('pétales', () => {
  it('jamais plus de 14', () => {
    expect(MAX_PETALS).toBeLessThanOrEqual(14);
    expect(petalSpecs(50, () => 0.5)).toHaveLength(MAX_PETALS);
    expect(petalSpecs(6, Math.random)).toHaveLength(6);
  });
  it('valeurs bornées', () => {
    for (const p of petalSpecs(14, Math.random)) {
      expect(p.left).toBeGreaterThanOrEqual(0);
      expect(p.left).toBeLessThanOrEqual(100);
      expect(p.duration).toBeGreaterThanOrEqual(9);
    }
  });
});
