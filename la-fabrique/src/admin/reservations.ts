// Réservations côté gérant : « Aujourd’hui » (par service, couverts / capacité, statuts),
// « À venir » (14 jours) et « Ajouter » (réservation prise au téléphone).
// Lecture et mises à jour via supabase-js sous RLS (politiques gérant de 0003_admin.sql).
import type { SupabaseClient } from '@supabase/supabase-js';
import { parisNow, slotsFor } from '../lib/schedule';
import { frDate, frTime } from '../../supabase/functions/_shared/format.ts';
import {
  addDays,
  byService,
  coversLabel,
  groupByDay,
  SERVICE_LABELS,
  validatePhoneBooking,
  type Booking,
  type Closure,
  type PhoneField,
  type Status,
} from './bookings';
import { settings } from './settings';
import { busy, confirmer, el, errorMessage, toast } from './dom';

const COLUMNS = 'id, day, slot, service, party, name, email, phone, note, status, source';
const UPCOMING_DAYS = 14;
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const frTimeNow = () => frTime(parisNow().time);

const STATUS_DONE: Record<Status, string> = {
  confirmed: 'Remise en attente',
  arrived: 'Arrivée notée',
  no_show: 'Noté : pas venu',
  cancelled: 'Réservation annulée',
};
const STATUS_CHIP: Partial<Record<Status, string>> = { arrived: 'Arrivé', no_show: 'Pas venu', cancelled: 'Annulée' };

/** Annulation avec confirmation ; renvoie true si le gérant a confirmé. */
const confirmCancel = (b: Booking) =>
  confirmer(
    `Annuler la table de ${b.name} ?`,
    `${capitalize(frDate(b.day))} à ${frTime(b.slot)}, ${b.party} pers. Le client ne reçoit pas d’e-mail : prévenez-le si besoin.`,
    'Oui, annuler',
  );

/** Met à jour le statut ; renvoie false (et affiche l'erreur) si la base refuse. */
async function updateStatus(sb: SupabaseClient, id: string, status: Status): Promise<boolean> {
  const { data, error } = await sb.from('reservations').update({ status }).eq('id', id).select('id');
  if (error || !data?.length) {
    toast(errorMessage(error, 'Le changement n’a pas été enregistré. Réessayez.'), 'erreur');
    return false;
  }
  toast(STATUS_DONE[status]);
  return true;
}

function phoneLink(phone: string | null) {
  if (!phone) return null;
  return el('a', { className: 'resa__tel', href: `tel:${phone.replace(/[^\d+]/g, '')}` }, phone);
}

/** Ligne d'une réservation (texte via textContent uniquement). */
function bookingRow(b: Booking, actions: HTMLElement | null) {
  const chip = STATUS_CHIP[b.status];
  return el(
    'li',
    { className: `resa resa--${b.status}`, 'data-id': b.id },
    el('p', { className: 'resa__heure' }, frTime(b.slot)),
    el(
      'div',
      { className: 'resa__corps' },
      el(
        'p',
        { className: 'resa__qui' },
        el('span', { className: 'resa__nom' }, b.name),
        el('span', { className: 'resa__couverts' }, `${b.party} pers.`),
        chip ? el('span', { className: `pastille pastille--${b.status}` }, chip) : null,
        b.source === 'telephone' ? el('span', { className: 'pastille pastille--tel' }, 'Tél.') : null,
      ),
      phoneLink(b.phone),
      b.note ? el('p', { className: 'resa__note' }, b.note) : null,
    ),
    actions,
  );
}

function meter(covers: number, capacity: number) {
  const pct = capacity > 0 ? Math.min(100, Math.round((covers / capacity) * 100)) : 100;
  const bar = el('span', { className: 'jauge__barre' }, el('span', { className: 'jauge__plein' }));
  (bar.firstChild as HTMLElement).style.width = `${pct}%`;
  const full = covers >= capacity;
  return el(
    'div',
    { className: `jauge${full ? ' jauge--complet' : ''}`, 'aria-label': coversLabel(covers, capacity) },
    el('p', { className: 'jauge__texte', 'aria-hidden': 'true' }, el('b', {}, String(covers)), ` / ${capacity} couvert${covers > 1 ? 's' : ''}`),
    bar,
  );
}

// ---------------------------------------------------------------- Aujourd’hui

export function initToday(sb: SupabaseClient, root: HTMLElement) {
  const list = root.querySelector<HTMLElement>('[data-jour-liste]')!;
  const dateEl = root.querySelector<HTMLElement>('[data-jour-date]')!;
  const stamp = root.querySelector<HTMLElement>('[data-jour-maj]')!;
  const refresh = root.querySelector<HTMLButtonElement>('[data-actualiser]')!;
  let rows: Booking[] = [];
  let closures: Closure[] = [];
  let day = parisNow().date;
  let pending = 0;

  const setStatus = async (b: Booking, status: Status) => {
    if (status === 'cancelled' && !(await confirmCancel(b))) return;
    const before = b.status;
    b.status = status; // tout de suite à l'écran, annulé si la base refuse
    render();
    pending++;
    const ok = await updateStatus(sb, b.id, status);
    pending--;
    if (!ok) {
      b.status = before;
      render();
    }
  };

  const actionsFor = (b: Booking) => {
    const btn = (label: string, cls: string, status: Status, aria: string) => {
      const x = el('button', { type: 'button', className: `bouton ${cls}`, 'aria-label': `${aria} ${b.name}` }, label);
      x.addEventListener('click', () => void setStatus(b, status));
      return x;
    };
    if (b.status === 'confirmed') {
      return el(
        'div',
        { className: 'resa__actions' },
        btn('Arrivé', 'bouton--arrive', 'arrived', 'Arrivé :'),
        btn('Pas venu', 'bouton--neutre', 'no_show', 'Pas venu :'),
        btn('Annuler', 'bouton--danger', 'cancelled', 'Annuler la table de'),
      );
    }
    if (b.status === 'arrived' || b.status === 'no_show') {
      return el('div', { className: 'resa__actions resa__actions--fin' }, btn('Remettre en attente', 'bouton--discret', 'confirmed', 'Remettre en attente :'));
    }
    return null;
  };

  function render() {
    dateEl.textContent = capitalize(frDate(day));
    const services = byService(day, rows);
    if (!services.length) {
      list.replaceChildren(el('p', { className: 'vide' }, 'Fermé aujourd’hui. Rien à préparer.'));
      return;
    }
    list.replaceChildren(
      ...services.map((s) => {
        const closure = closures.find((c) => c.service === null || c.service === s.service);
        return el(
          'section',
          { className: 'service', 'aria-labelledby': `service-${s.service}` },
          el('header', { className: 'service__tete' }, el('h2', { id: `service-${s.service}` }, s.label), meter(s.covers, settings.online_capacity)),
          closure ? el('p', { className: 'service__ferme' }, `Fermé en ligne${closure.reason ? ` : ${closure.reason}` : ''}`) : null,
          s.rows.length
            ? el('ul', { className: 'resas', role: 'list' }, ...s.rows.map((b) => bookingRow(b, actionsFor(b))))
            : el('p', { className: 'vide' }, 'Aucune réservation pour l’instant.'),
        );
      }),
    );
  }

  async function load(manual = false) {
    if (pending) return; // une mise à jour est en route : on ne l'écrase pas
    day = parisNow().date;
    const [r, c] = await Promise.all([
      sb.from('reservations').select(COLUMNS).eq('day', day).order('slot'),
      sb.from('closures').select('day, service, reason').eq('day', day),
    ]);
    if (r.error) {
      if (manual || !rows.length) toast(errorMessage(r.error, 'Impossible de charger les réservations.'), 'erreur');
      return;
    }
    rows = r.data as Booking[];
    closures = (c.data ?? []) as Closure[];
    stamp.textContent = `Mis à jour à ${frTimeNow()}`;
    render();
    if (manual) toast('À jour');
  }

  refresh.addEventListener('click', () => void busy(refresh, () => load(true)));

  return { show: () => load(), refresh: () => load(), render };
}

// ---------------------------------------------------------------- À venir

export function initUpcoming(sb: SupabaseClient, root: HTMLElement) {
  const list = root.querySelector<HTMLElement>('[data-avenir-liste]')!;
  let rows: Booking[] = [];

  const cancelButton = (b: Booking) => {
    const x = el('button', { type: 'button', className: 'bouton bouton--danger', 'aria-label': `Annuler la table de ${b.name}` }, 'Annuler');
    x.addEventListener('click', async () => {
      if (!(await confirmCancel(b))) return;
      await busy(x, async () => {
        if (await updateStatus(sb, b.id, 'cancelled')) {
          rows = rows.filter((r) => r.id !== b.id);
          render();
        }
      });
    });
    return el('div', { className: 'resa__actions resa__actions--fin' }, x);
  };

  function render() {
    if (!rows.length) {
      list.replaceChildren(el('p', { className: 'vide' }, `Aucune réservation dans les ${UPCOMING_DAYS} prochains jours.`));
      return;
    }
    list.replaceChildren(
      ...groupByDay(rows).map((d) =>
        el(
          'section',
          { className: 'jour' },
          el(
            'header',
            { className: 'jour__tete' },
            el('h2', {}, capitalize(frDate(d.day))),
            el(
              'p',
              { className: 'jour__couverts' },
              ...byService(d.day, d.rows)
                .filter((s) => s.rows.length)
                .map((s) => el('span', {}, `${s.label} : ${coversLabel(s.covers, settings.online_capacity)}`)),
            ),
          ),
          el('ul', { className: 'resas resas--compactes', role: 'list' }, ...d.rows.map((b) => bookingRow(b, cancelButton(b)))),
        ),
      ),
    );
  }

  return {
    async show() {
      const today = parisNow().date;
      const { data, error } = await sb
        .from('reservations')
        .select(COLUMNS)
        .gt('day', today)
        .lte('day', addDays(today, UPCOMING_DAYS))
        .in('status', ['confirmed', 'arrived'])
        .order('day')
        .order('slot');
      if (error) {
        list.replaceChildren(el('p', { className: 'vide' }, 'Impossible de charger les réservations. Vérifiez le réseau.'));
        return;
      }
      rows = data as Booking[];
      render();
    },
  };
}

// ---------------------------------------------------------------- Ajouter (téléphone)

export function initAdd(sb: SupabaseClient, form: HTMLFormElement, onAdded: (day: string) => void) {
  const f = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  const dayInput = f('day') as HTMLInputElement;
  const slotSelect = f('slot') as HTMLSelectElement;
  const partyInput = f('party') as HTMLInputElement;
  const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const errorBox = form.querySelector<HTMLElement>('[data-erreur]')!;

  const fillSlots = () => {
    const day = dayInput.value;
    const keep = slotSelect.value;
    const groups = (['brunch', 'soir'] as const)
      .map((s) => ({ s, slots: day ? slotsFor(day, s) : [] }))
      .filter((g) => g.slots.length);
    slotSelect.replaceChildren(
      el('option', { value: '' }, !day ? 'Choisissez d’abord le jour' : groups.length ? 'Choisir l’heure' : 'Fermé ce jour-là'),
      ...groups.map((g) =>
        el('optgroup', { label: SERVICE_LABELS[g.s] }, ...g.slots.map((t) => el('option', { value: t, selected: t === keep }, frTime(t)))),
      ),
    );
    slotSelect.disabled = !groups.length;
  };
  dayInput.addEventListener('change', fillSlots);

  for (const b of form.querySelectorAll<HTMLButtonElement>('[data-pas]')) {
    b.addEventListener('click', () => {
      const next = (Number(partyInput.value) || 0) + Number(b.dataset.pas);
      partyInput.value = String(Math.min(settings.max_party, Math.max(1, next)));
    });
  }

  const showError = (message: string, field?: PhoneField) => {
    errorBox.textContent = message;
    errorBox.hidden = false;
    for (const x of form.querySelectorAll('[aria-invalid]')) x.removeAttribute('aria-invalid');
    if (field) {
      const input = f(field);
      input.setAttribute('aria-invalid', 'true');
      input.focus();
    }
  };
  form.addEventListener('input', () => (errorBox.hidden = true));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = validatePhoneBooking(
      {
        day: dayInput.value,
        slot: slotSelect.value,
        party: Number(partyInput.value),
        name: f('name').value,
        phone: f('phone').value,
        email: f('email').value,
        note: f('note').value,
      },
      settings.max_party,
    );
    if (!v.ok) return showError(v.message, v.field);
    await busy(submit, async () => {
      const b = v.value;
      const { error } = await sb.rpc('admin_add_reservation', {
        p_day: b.day,
        p_slot: b.slot,
        p_party: b.party,
        p_name: b.name,
        p_email: b.email,
        p_phone: b.phone,
        p_note: b.note,
      });
      if (error) return showError(errorMessage(error, 'La réservation n’a pas été enregistrée. Réessayez.'));
      toast(`Réservation ajoutée : ${b.name}, ${frDate(b.day)} à ${frTime(b.slot)}`);
      for (const name of ['name', 'phone', 'email', 'note']) f(name).value = '';
      errorBox.hidden = true;
      onAdded(b.day);
    });
  });

  return {
    show() {
      const today = parisNow().date;
      dayInput.min = today;
      if (!dayInput.value || dayInput.value < today) dayInput.value = today;
      partyInput.max = String(settings.max_party);
      fillSlots();
    },
  };
}
