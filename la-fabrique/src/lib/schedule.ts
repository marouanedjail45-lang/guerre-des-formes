export type Service = 'brunch' | 'coffee' | 'soir';
export interface ServiceWindow {
  service: Service;
  open: string;
  close: string;
}

/** Durée d'occupation d'une table, en minutes. */
export const OCCUPANCY_MIN: Record<'brunch' | 'soir', number> = { brunch: 90, soir: 120 };

const SLOT_STEP_MIN = 30;
const LAST_SLOT_BEFORE_CLOSE_MIN = 60;

const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
export const LABELS: Record<Service, string> = { coffee: 'Coffee shop', brunch: 'Brunch', soir: 'Le soir' };

function dayOfWeek(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = dimanche
}

/** '2026-12-08', 3 -> '2026-12-11' (dates calendaires, sans fuseau). */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const toMin = (t: string): number => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
const fromMin = (n: number): string =>
  `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

/** '16:00' -> '16h', '22:30' -> '22h30' */
export const fmt = (t: string): string => {
  const [h, m] = t.split(':');
  return `${Number(h)}h${m === '00' ? '' : m}`;
};

/**
 * Horaires (décembre 2026) : lundi fermé ; mar–sam coffee shop 16h–19h puis le soir jusqu'à
 * 22h30 (mar–jeu) ou 23h (ven–sam) ; dimanche soir seulement, 18h–22h30.
 * Le brunch (type 'brunch' conservé) revient en janvier : rajouter sa fenêtre ici et en base.
 */
export function windowsFor(date: string): ServiceWindow[] {
  const dow = dayOfWeek(date);
  if (dow === 1) return [];
  if (dow === 0) return [{ service: 'soir', open: '18:00', close: '22:30' }];
  return [
    { service: 'coffee', open: '16:00', close: '19:00' },
    { service: 'soir', open: '19:00', close: dow === 5 || dow === 6 ? '23:00' : '22:30' },
  ];
}

/** Horizon de réservation en ligne (jours), aussi celui des fermetures lues côté public. */
export const DAYS_AHEAD = 60;

/** Fermeture exceptionnelle saisie par le gérant (service null = toute la journée). */
export interface Closure {
  day: string; // AAAA-MM-JJ
  service: 'brunch' | 'soir' | null;
}

/**
 * Services réellement ouverts ce jour-là : horaires habituels moins les fermetures.
 * Une fermeture de toute la journée ferme aussi le coffee shop ; une fermeture d'un
 * service (brunch ou soir) laisse le reste ouvert.
 */
export function openWindows(date: string, closures: readonly Closure[] = []): ServiceWindow[] {
  const today = closures.filter((c) => c.day === date);
  if (today.some((c) => c.service === null)) return [];
  return windowsFor(date).filter((w) => !today.some((c) => c.service === w.service));
}

/** Jour réservable en ligne : au moins un service réservable (brunch ou soir) ouvert. */
export function bookableDay(date: string, closures: readonly Closure[] = []): boolean {
  return openWindows(date, closures).some((w) => w.service !== 'coffee');
}

export function slotsFor(date: string, service: 'brunch' | 'soir'): string[] {
  const w = windowsFor(date).find((x) => x.service === service);
  if (!w) return [];
  const last = toMin(w.close) - LAST_SLOT_BEFORE_CLOSE_MIN;
  const out: string[] = [];
  for (let m = toMin(w.open); m <= last; m += SLOT_STEP_MIN) out.push(fromMin(m));
  return out;
}

const parisFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function parisNow(d: Date = new Date()): { date: string; time: string } {
  const p = Object.fromEntries(parisFmt.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

export function openStatus(d: Date, closures: readonly Closure[] = []): { open: boolean; label: string } {
  const { date, time } = parisNow(d);
  const now = toMin(time);
  if (closures.some((c) => c.day === date && c.service === null)) return { open: false, label: 'Fermé aujourd’hui' };
  const today = openWindows(date, closures);

  const current = today.find((w) => now >= toMin(w.open) && now < toMin(w.close));
  if (current) {
    return { open: true, label: `Ouvert · ${LABELS[current.service]} jusqu’à ${fmt(current.close)}` };
  }

  const later = today.find((w) => toMin(w.open) > now);
  if (later) {
    const alreadyClosed = today.some((w) => toMin(w.close) <= now);
    return { open: false, label: `Fermé · ${alreadyClosed ? 'Réouvre' : 'Ouvre'} à ${fmt(later.open)}` };
  }

  for (let i = 1; i <= 7; i++) {
    const next = addDays(date, i);
    const ws = openWindows(next, closures);
    if (ws.length) {
      const when = i === 1 ? 'demain' : DAYS[dayOfWeek(next)];
      return { open: false, label: `Fermé · Ouvre ${when} à ${fmt(ws[0].open)}` };
    }
  }
  return { open: false, label: 'Fermé' };
}
