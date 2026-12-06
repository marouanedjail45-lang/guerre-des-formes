// Horaires lisibles pour le site, tirés de windowsFor (seule source de vérité).
import { windowsFor, parisNow, fmt, type Service, type ServiceWindow } from './schedule';
import type { Moment } from './menu';

/** Une semaine type (lundi 7 → dimanche 13 décembre 2026) suffit : les horaires sont hebdomadaires. */
export const REFERENCE_WEEK = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];

const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

/** '16:00', '22:30' -> '16h – 22h30' */
export const fmtRange = (open: string, close: string): string => `${fmt(open)} – ${fmt(close)}`;

/** Lundi → dimanche, avec les services de chaque jour. */
export function weekHours(): { day: string; windows: ServiceWindow[] }[] {
  return REFERENCE_WEEK.map((date, i) => ({ day: DAY_NAMES[i], windows: windowsFor(date) }));
}

const lower = (s: string) => s.toLowerCase();
function dayRange(first: number, last: number): string {
  if (first === last) return `Le ${lower(DAY_NAMES[first])}`;
  if (last === first + 1) return `${DAY_NAMES[first]} et ${lower(DAY_NAMES[last])}`;
  return `Du ${lower(DAY_NAMES[first])} au ${lower(DAY_NAMES[last])}`;
}

/** Jours consécutifs aux mêmes horaires regroupés : [{ days: 'Du mardi au vendredi', hours: '16h – 19h' }]. */
export function momentSummary(service: Service): { days: string; hours: string }[] {
  const out: { days: string; hours: string }[] = [];
  let run: { first: number; last: number; hours: string } | null = null;
  const flush = () => {
    if (run) out.push({ days: dayRange(run.first, run.last), hours: run.hours });
    run = null;
  };
  weekHours().forEach(({ windows }, i) => {
    const w = windows.find((x) => x.service === service);
    const hours = w ? fmtRange(w.open, w.close) : null;
    if (run && hours === run.hours && i === run.last + 1) run.last = i;
    else {
      flush();
      if (hours) run = { first: i, last: i, hours };
    }
  });
  flush();
  return out;
}

/**
 * Onglet de carte à ouvrir au chargement : le moment en cours s'il y en a un,
 * sinon le brunch le week-end et le soir en semaine (lundi compris).
 */
export function defaultMoment(d: Date): Moment {
  const { date, time } = parisNow(d);
  const current = windowsFor(date).find((w) => time >= w.open && time < w.close);
  if (current) return current.service;
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
  return dow === 0 || dow === 6 ? 'brunch' : 'soir';
}
