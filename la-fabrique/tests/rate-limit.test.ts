import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../supabase/functions/_shared/rate-limit.ts';

describe('createRateLimiter', () => {
  it('5 essais par heure et par clé, puis refus, puis à nouveau autorisé', () => {
    let now = 0;
    const rl = createRateLimiter(5, 3_600_000, () => now);
    for (let i = 0; i < 5; i++) expect(rl.hit('1.2.3.4')).toBe(true);
    expect(rl.hit('1.2.3.4')).toBe(false);
    expect(rl.hit('5.6.7.8')).toBe(true);
    now = 3_600_001;
    expect(rl.hit('1.2.3.4')).toBe(true);
  });

  it('fenêtre glissante', () => {
    let now = 0;
    const rl = createRateLimiter(2, 1000, () => now);
    rl.hit('k');
    now = 600;
    rl.hit('k');
    now = 900;
    expect(rl.hit('k')).toBe(false);
    now = 1001; // le premier essai sort de la fenêtre
    expect(rl.hit('k')).toBe(true);
  });
});
