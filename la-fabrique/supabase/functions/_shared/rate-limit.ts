// Limite de fréquence en mémoire (fenêtre glissante), par clé (IP).
// En mémoire d'une instance de fonction : protection anti-rafale, pas un quota global.
export interface RateLimiter {
  /** Enregistre un essai ; renvoie false si la limite est dépassée. */
  hit(key: string): boolean;
}

export function createRateLimiter(limit: number, windowMs: number, now: () => number = Date.now): RateLimiter {
  const hits = new Map<string, number[]>();
  let lastSweep = now();

  const sweep = (t: number) => {
    if (t - lastSweep < windowMs) return;
    lastSweep = t;
    for (const [k, list] of hits) if (list.every((x) => t - x >= windowMs)) hits.delete(k);
  };

  return {
    hit(key) {
      const t = now();
      sweep(t);
      const recent = (hits.get(key) ?? []).filter((x) => t - x < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(t);
      hits.set(key, recent);
      return true;
    },
  };
}
