// Formulaire de réservation : couverts, jour (60 jours, lundis et fermetures exceptionnelles
// grisés), créneaux depuis
// get_availability, coordonnées, envoi à la fonction `reserve`, carte de confirmation.
import { scrollBehavior } from '../lib/motion';
import { bookingClient, type BookingClient, type Slot } from '../lib/booking-client';
import { addDays, bookableDay, DAYS_AHEAD, parisNow, type Closure } from '../lib/schedule';
import { frDate, frDateParts, frParty, frTime } from '../../supabase/functions/_shared/format.ts';
import { validateReserveInput, type ReserveField } from '../../supabase/functions/_shared/validation.ts';

const SERVICES: { key: Slot['service']; label: string }[] = [
  { key: 'brunch', label: 'Brunch' },
  { key: 'soir', label: 'Le soir' },
];


function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string | boolean> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props) as HTMLElementTagNameMap[K];
  node.append(...children);
  return node;
}

export function initReservation(form: HTMLFormElement, client: BookingClient | null = bookingClient()): void {
  if (!client) return;
  const api = client;
  const q = <T extends Element>(sel: string) => {
    const found = form.querySelector<T>(sel) ?? document.querySelector<T>(sel);
    if (!found) throw new Error(`Réservation : ${sel} introuvable`);
    return found;
  };

  // Valeur du build (8) tout de suite, puis celle réglée par le gérant (get_public_settings).
  let maxParty = Number(form.dataset.maxParty) || 8;
  const partyLabel = q<HTMLOutputElement>('[data-party-label]');
  const minus = q<HTMLButtonElement>('[data-party-moins]');
  const plus = q<HTMLButtonElement>('[data-party-plus]');
  const track = q<HTMLElement>('[data-jours]');
  const slotsBox = q<HTMLElement>('[data-creneaux]');
  const errorBox = q<HTMLElement>('[data-erreur]');
  const recap = q<HTMLElement>('[data-recap]');
  const submit = q<HTMLButtonElement>('[data-envoyer]');
  const success = q<HTMLElement>('[data-succes]');

  const state = { party: 2, day: '', slot: '', pending: false };
  // Fermetures exceptionnelles (lues ensuite) : un jour fermé est grisé comme un lundi.
  let closures: Closure[] = [];
  const bookable = (date: string) => bookableDay(date, closures);
  let request = 0;
  let partyTimer: ReturnType<typeof setTimeout> | undefined;

  // ---------- 1. Couverts ----------
  const renderParty = () => {
    partyLabel.value = frParty(state.party);
    minus.disabled = state.party <= 1;
    plus.disabled = state.party >= maxParty;
  };
  const changeParty = (delta: number) => {
    const next = Math.min(maxParty, Math.max(1, state.party + delta));
    if (next === state.party) return;
    state.party = next;
    renderParty();
    renderRecap();
    clearTimeout(partyTimer);
    partyTimer = setTimeout(() => void loadSlots(), 250);
  };
  minus.addEventListener('click', () => changeParty(-1));
  plus.addEventListener('click', () => changeParty(1));

  // ---------- 2. Jours ----------
  const today = parisNow().date;
  const days = Array.from({ length: DAYS_AHEAD + 1 }, (_, i) => addDays(today, i));
  const dayInputs = new Map<string, { input: HTMLInputElement; month: HTMLElement }>();
  const paintDay = (day: string) => {
    const d = dayInputs.get(day);
    if (!d) return;
    const open = bookable(day);
    d.input.disabled = !open;
    d.input.setAttribute('aria-label', `${frDate(day)}${day === today ? ", aujourd’hui" : ''}${open ? '' : ', fermé'}`);
    d.month.textContent = open ? frDateParts(day).month : 'fermé';
  };
  track.replaceChildren(
    ...days.map((day, i) => {
      const p = frDateParts(day);
      const input = el('input', { type: 'radio', name: 'day', value: day });
      const month = el('small', {});
      dayInputs.set(day, { input, month });
      paintDay(day);
      return el('label', { className: 'jour' }, input, el('span', {}, el('small', {}, i === 0 ? 'auj.' : p.weekday), el('b', {}, p.day), month));
    }),
  );
  const scrollDayIntoView = (day: string) => {
    const label = track.querySelector<HTMLInputElement>(`input[value="${day}"]`)?.parentElement;
    if (!label) return;
    const left = label.offsetLeft - track.offsetLeft - 8;
    if (left < track.scrollLeft || left + label.offsetWidth > track.scrollLeft + track.clientWidth) {
      track.scrollTo({ left: Math.max(0, left), behavior: scrollBehavior() });
    }
  };
  const selectDay = (day: string, auto = false) => {
    state.day = day;
    state.slot = '';
    const input = track.querySelector<HTMLInputElement>(`input[value="${day}"]`);
    if (input) input.checked = true;
    scrollDayIntoView(day);
    renderRecap();
    void loadSlots(auto);
  };
  track.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name === 'day') selectDay(t.value);
  });
  const page = (dir: 1 | -1) => track.scrollBy({ left: dir * track.clientWidth * 0.8, behavior: scrollBehavior() });
  q<HTMLButtonElement>('[data-jours-prec]').addEventListener('click', () => page(-1));
  q<HTMLButtonElement>('[data-jours-suiv]').addEventListener('click', () => page(1));

  // ---------- 3. Créneaux ----------
  const info = (text: string, waiting = false, retry = false) => {
    const p = el('p', { className: `creneaux__info${waiting ? ' creneaux__info--attente' : ''}` }, text);
    if (retry) {
      const b = el('button', { type: 'button', className: 'creneaux__reessayer' }, 'Réessayer');
      b.addEventListener('click', () => void loadSlots());
      p.append(b);
    }
    slotsBox.replaceChildren(p);
  };

  const renderSlots = (slots: Slot[]) => {
    if (!slots.some((s) => s.slot === state.slot)) state.slot = '';
    if (!slots.length) {
      info(`Plus de place en ligne le ${frDate(state.day)} pour ${frParty(state.party)}. Essayez un autre jour.`);
      return;
    }
    slotsBox.replaceChildren(
      ...SERVICES.filter((s) => slots.some((x) => x.service === s.key)).map((s) => {
        const name = el('p', { className: 'creneaux__nom', id: `creneaux-${s.key}` }, s.label);
        const list = el('div', { className: 'creneaux__liste' });
        list.setAttribute('role', 'group');
        list.setAttribute('aria-labelledby', name.id);
        list.append(
          ...slots
            .filter((x) => x.service === s.key)
            .map((x) =>
              el(
                'label',
                { className: 'creneau' },
                el('input', { type: 'radio', name: 'slot', value: x.slot, checked: x.slot === state.slot }),
                el('span', {}, frTime(x.slot)),
              ),
            ),
        );
        return el('div', { className: 'creneaux__groupe' }, name, list);
      }),
    );
  };

  async function loadSlots(auto = false): Promise<void> {
    if (!state.day) return;
    const id = ++request;
    info('On regarde les places…', true);
    try {
      const slots = await api.getAvailability(state.day, state.party);
      if (id !== request) return;
      // Au chargement : si le premier jour ouvert est déjà complet (ou trop tard), on passe au suivant.
      if (auto && !slots.length) {
        const next = days.find((d) => d > state.day && bookable(d));
        if (next && next <= addDays(today, 7)) return selectDay(next, true);
      }
      renderSlots(slots);
    } catch {
      if (id !== request) return;
      state.slot = '';
      info('Impossible de charger les horaires.', false, true);
    }
    renderRecap();
  }

  slotsBox.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name !== 'slot') return;
    state.slot = t.value;
    renderRecap();
  });

  // ---------- Récapitulatif, erreurs ----------
  function renderRecap() {
    recap.textContent = state.day && state.slot
      ? `${capitalize(frDate(state.day))} à ${frTime(state.slot)}, ${frParty(state.party)}`
      : state.day
        ? 'Choisissez une heure.'
        : 'Choisissez un jour et une heure.';
  }
  const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  const showError = (message: string) => {
    errorBox.textContent = message;
    errorBox.hidden = false;
  };
  const clearError = () => {
    errorBox.hidden = true;
    errorBox.textContent = '';
    for (const f of form.querySelectorAll('[aria-invalid]')) f.removeAttribute('aria-invalid');
  };
  form.addEventListener('input', (e) => (e.target as HTMLElement).removeAttribute('aria-invalid'));

  const focusField = (field: ReserveField | undefined) => {
    if (field === 'day' || field === 'slot') {
      const target = field === 'day' ? track : slotsBox;
      target.closest('fieldset')?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
      target.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus({ preventScroll: true });
      return;
    }
    const input = field && form.elements.namedItem(field);
    if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) {
      input.setAttribute('aria-invalid', 'true');
      input.focus();
    }
  };

  // ---------- Envoi ----------
  const setPending = (on: boolean) => {
    state.pending = on;
    submit.setAttribute('aria-disabled', String(on));
    submit.textContent = on ? 'Un instant…' : 'Réserver la table';
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.pending) return;
    clearError();
    const data = new FormData(form);
    const raw = {
      day: state.day,
      slot: state.slot,
      party: state.party,
      name: String(data.get('name') ?? ''),
      email: String(data.get('email') ?? ''),
      phone: String(data.get('phone') ?? ''),
      note: String(data.get('note') ?? ''),
      consent: data.get('consent') === 'on',
      website: String(data.get('website') ?? ''),
    };
    const v = validateReserveInput(raw);
    if (!v.ok && !('bot' in v)) {
      showError(v.message);
      focusField(v.field);
      return;
    }
    // Champ piège rempli : on transmet tel quel, le serveur répond « ok » sans rien enregistrer.
    const input = v.ok ? v.value : (raw as unknown as Parameters<typeof api.reserve>[0]);

    setPending(true);
    const res = await api.reserve(input);
    setPending(false);

    if (!res.ok) {
      showError(res.message);
      errorBox.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
      // Conflit (complet, délai…) : les places ont pu bouger, on recharge les créneaux.
      if (res.status === 409) void loadSlots();
      return;
    }

    q<HTMLElement>('[data-r-jour]').textContent = capitalize(frDate(input.day));
    q<HTMLElement>('[data-r-heure]').textContent = frTime(input.slot);
    q<HTMLElement>('[data-r-couverts]').textContent = frParty(input.party);
    q<HTMLElement>('[data-r-email]').textContent = input.email;
    q<HTMLElement>('[data-mail-ok]').hidden = !res.emailed;
    q<HTMLElement>('[data-mail-ko]').hidden = res.emailed;
    form.hidden = true;
    success.hidden = false;
    success.closest('.resa__carte')?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    q<HTMLElement>('[data-succes-titre]').focus({ preventScroll: true });
  });

  q<HTMLButtonElement>('[data-encore]').addEventListener('click', () => {
    // On garde les coordonnées, on repart du choix du créneau.
    success.hidden = true;
    form.hidden = false;
    const note = form.elements.namedItem('note');
    if (note instanceof HTMLTextAreaElement) note.value = '';
    clearError();
    void loadSlots();
    track.closest('fieldset')?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  });

  // ---------- Démarrage ----------
  renderParty();
  void api.getMaxParty().then((n) => {
    if (n === null || n === maxParty) return;
    maxParty = n;
    for (const out of document.querySelectorAll('[data-max-party-label]')) out.textContent = String(n);
    if (state.party > n) {
      state.party = n;
      renderRecap();
      void loadSlots();
    }
    renderParty();
  });
  form.hidden = false;
  const first = days.find(bookable);
  if (first) selectDay(first, true);

  void api.getClosures(today, days[days.length - 1]).then((c) => {
    if (!c.length) return;
    closures = c;
    days.forEach(paintDay);
    // Le jour choisi vient d'être fermé : on passe au prochain jour ouvert.
    if (state.day && !bookable(state.day)) {
      const next = days.find((d) => d > state.day && bookable(d));
      if (next) selectDay(next, true);
      else {
        state.day = '';
        state.slot = '';
        const checked = track.querySelector<HTMLInputElement>('input:checked');
        if (checked) checked.checked = false;
        slotsBox.replaceChildren();
        renderRecap();
      }
    }
  });
}
