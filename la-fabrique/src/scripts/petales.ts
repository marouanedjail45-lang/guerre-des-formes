// Pétales de sakura qui tombent dans l'accueil. Purement décoratif : aria-hidden,
// pointer-events none (en CSS), et rien du tout si l'utilisateur demande moins d'animations.
export const MAX_PETALS = 14;

export interface PetalSpec {
  left: number; // %
  size: number; // px
  delay: number; // s (négatif : déjà en chute au chargement)
  duration: number; // s
  drift: number; // px, dérive horizontale
  spin: number; // deg
}

export function petalSpecs(count: number, rand: () => number): PetalSpec[] {
  const n = Math.min(Math.max(0, Math.floor(count)), MAX_PETALS);
  return Array.from({ length: n }, () => ({
    left: Math.round(rand() * 100),
    size: Math.round(9 + rand() * 9),
    delay: -Math.round(rand() * 14),
    duration: Math.round(9 + rand() * 8),
    drift: Math.round(40 + rand() * 90) * (rand() < 0.5 ? -1 : 1),
    spin: Math.round(180 + rand() * 360),
  }));
}

export function startPetals(host: HTMLElement): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const count = window.innerWidth < 720 ? 8 : MAX_PETALS;
  const frag = document.createDocumentFragment();
  for (const p of petalSpecs(count, Math.random)) {
    const el = document.createElement('span');
    el.className = 'petale';
    el.style.cssText = `left:${p.left}%;--s:${p.size}px;--d:${p.duration}s;--delay:${p.delay}s;--x:${p.drift}px;--r:${p.spin}deg`;
    frag.append(el);
  }
  host.append(frag);
}
