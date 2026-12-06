import { describe, it, expect, afterEach, vi } from 'vitest';
import { scrollBehavior } from '../src/lib/motion';

afterEach(() => vi.unstubAllGlobals());

describe('scrollBehavior', () => {
  it('défile en douceur par défaut', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    expect(scrollBehavior()).toBe('smooth');
  });
  it('défile sans animation si prefers-reduced-motion', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('prefers-reduced-motion') }));
    expect(scrollBehavior()).toBe('auto');
  });
});
