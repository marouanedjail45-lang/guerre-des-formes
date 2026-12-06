// Pastille « Ouvert · … / Fermé · … » de l'accueil, recalculée chaque minute.
// Avec Supabase branché, tient compte des fermetures exceptionnelles saisies par le gérant ;
// sans (site statique), seuls les horaires habituels comptent.
import { addDays, DAYS_AHEAD, openStatus, parisNow, type Closure } from '../lib/schedule';
import { bookingClient, type BookingClient } from '../lib/booking-client';

export function startStatus(el: HTMLElement, client: BookingClient | null = bookingClient()): void {
  const label = el.querySelector<HTMLElement>('[data-status-label]') ?? el;
  let closures: Closure[] = [];
  const update = () => {
    const s = openStatus(new Date(), closures);
    label.textContent = s.label;
    el.dataset.open = String(s.open);
    el.hidden = false;
  };
  update();
  setInterval(update, 60_000);
  if (client) {
    const today = parisNow().date;
    void client.getClosures(today, addDays(today, DAYS_AHEAD)).then((c) => {
      closures = c;
      update();
    });
  }
}
