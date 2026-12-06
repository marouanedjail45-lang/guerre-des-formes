// Page /annulation?t=<jeton> : confirmation, puis appel à la fonction `cancel`.
import { bookingClient, type BookingClient } from '../lib/booking-client';

type Etat = 'confirmer' | 'annulee' | 'deja' | 'invalide' | 'indisponible';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function initAnnulation(root: HTMLElement, client: BookingClient | null = bookingClient()): void {
  const show = (etat: Etat, focus = false) => {
    for (const el of root.querySelectorAll<HTMLElement>('[data-etat]')) el.hidden = el.dataset.etat !== etat;
    if (focus) root.querySelector<HTMLElement>(`[data-etat="${etat}"] h1`)?.focus();
  };

  if (!client) return show('indisponible');
  const token = new URLSearchParams(location.search).get('t')?.trim() ?? '';
  if (!UUID_RE.test(token)) return show('invalide');
  show('confirmer');

  const button = root.querySelector<HTMLButtonElement>('[data-annuler]');
  const error = root.querySelector<HTMLElement>('[data-erreur]');
  button?.addEventListener('click', async () => {
    if (button.getAttribute('aria-disabled') === 'true') return;
    button.setAttribute('aria-disabled', 'true');
    button.textContent = 'Un instant…';
    if (error) error.hidden = true;

    const res = await client.cancel(token);
    if (res.ok) return show(res.already ? 'deja' : 'annulee', true);
    if (res.status === 409 || res.status === 400) return show('invalide', true);

    button.removeAttribute('aria-disabled');
    button.textContent = 'Oui, annuler ma réservation';
    if (error) {
      error.textContent = res.message;
      error.hidden = false;
    }
  });
}
