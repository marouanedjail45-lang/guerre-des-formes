// Fermetures exceptionnelles : un jour entier ou un service (vacances, privatisation).
import type { SupabaseClient } from '@supabase/supabase-js';
import { parisNow } from '../lib/schedule';
import { closureLabel, type Closure } from './bookings';
import { busy, el, errorMessage, toast } from './dom';

export function initClosures(sb: SupabaseClient, root: HTMLElement): { show: () => Promise<void> } {
  const form = root.querySelector<HTMLFormElement>('[data-fermeture-form]')!;
  const list = root.querySelector<HTMLElement>('[data-fermetures]')!;
  const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const dayInput = form.elements.namedItem('day') as HTMLInputElement;

  const render = (rows: Closure[]) => {
    if (!rows.length) {
      list.replaceChildren(el('p', { className: 'vide' }, 'Aucune fermeture prévue. Le site suit les horaires habituels.'));
      return;
    }
    list.replaceChildren(
      el(
        'ul',
        { className: 'fermetures', role: 'list' },
        ...rows.map((c) => {
          const remove = el('button', { type: 'button', className: 'bouton bouton--discret' }, 'Rouvrir');
          remove.setAttribute('aria-label', `Rouvrir : ${closureLabel(c)}`);
          remove.addEventListener('click', () =>
            busy(remove, async () => {
              const { error } = await sb.from('closures').delete().eq('id', c.id!);
              if (error) return toast(errorMessage(error), 'erreur');
              toast('Fermeture retirée : les réservations sont rouvertes');
              await load();
            }),
          );
          return el(
            'li',
            { className: 'fermeture' },
            el('div', {}, el('p', { className: 'fermeture__quand' }, closureLabel(c)), c.reason ? el('p', { className: 'fermeture__raison' }, c.reason) : null),
            remove,
          );
        }),
      ),
    );
  };

  async function load() {
    const { data, error } = await sb
      .from('closures')
      .select('id, day, service, reason')
      .gte('day', parisNow().date)
      .order('day')
      .order('service', { nullsFirst: true });
    if (error) {
      list.replaceChildren(el('p', { className: 'vide' }, 'Impossible de charger les fermetures.'));
      return;
    }
    render(data as Closure[]);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const day = String(fd.get('day') ?? '');
    const service = String(fd.get('service') ?? '') || null;
    const reason = String(fd.get('reason') ?? '').trim() || null;
    if (!day) {
      dayInput.focus();
      return toast('Choisissez le jour à fermer.', 'erreur');
    }
    if (day < parisNow().date) return toast('Ce jour est déjà passé.', 'erreur');
    await busy(submit, async () => {
      const { error } = await sb.from('closures').insert({ day, service, reason });
      if (error) return toast(errorMessage(error), 'erreur');
      // Les réservations déjà prises ne sont pas annulées : on prévient le gérant.
      let q = sb.from('reservations').select('id', { count: 'exact', head: true }).eq('day', day).eq('status', 'confirmed');
      if (service) q = q.eq('service', service);
      const { count } = await q;
      form.reset();
      if (count) {
        toast(`Fermeture ajoutée. Attention : ${count} réservation${count > 1 ? 's' : ''} déjà prise${count > 1 ? 's' : ''} ce jour-là, à prévenir.`, 'alerte');
      } else {
        toast('Fermeture ajoutée : plus de réservation en ligne ce jour-là');
      }
      await load();
    });
  });

  return {
    async show() {
      dayInput.min = parisNow().date;
      await load();
    },
  };
}
