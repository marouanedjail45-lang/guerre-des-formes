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

function addDays(date: string, n: number): string {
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

export function windowsFor(date: string): ServiceWindow[] {
  const dow = dayOfWeek(date);
  if (dow === 1) return [];
  if (dow === 0 || dow === 6) {
    return [
      { service: 'brunch', open: '11:00', close: '15:00' },
      { service: 'soir', open: '17:00', close: '23:00' },
    ];
  }
  return [
    { service: 'coffee', open: '16:00', close: '19:00' },
    { service: 'soir', open: '19:00', close: '22:30' },
  ];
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

export function openStatus(d: Date): { open: boolean; label: string } {
  const { date, time } = parisNow(d);
  const now = toMin(time);
  const today = windowsFor(date);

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
    const ws = windowsFor(next);
    if (ws.length) {
      const when = i === 1 ? 'demain' : DAYS[dayOfWeek(next)];
      return { open: false, label: `Fermé · Ouvre ${when} à ${fmt(ws[0].open)}` };
    }
  }
  return { open: false, label: 'Fermé' };
}
