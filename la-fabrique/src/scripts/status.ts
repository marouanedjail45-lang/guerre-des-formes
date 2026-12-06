// Pastille « Ouvert · … / Fermé · … » de l'accueil, recalculée chaque minute.
import { openStatus } from '../lib/schedule';

export function startStatus(el: HTMLElement): void {
  const label = el.querySelector<HTMLElement>('[data-status-label]') ?? el;
  const update = () => {
    const s = openStatus(new Date());
    label.textContent = s.label;
    el.dataset.open = String(s.open);
    el.hidden = false;
  };
  update();
  setInterval(update, 60_000);
}
