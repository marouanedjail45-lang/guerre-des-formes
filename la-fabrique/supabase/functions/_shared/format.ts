// Dates, heures et couverts en français, partagés par le site et les fonctions (sans API Node/Deno).

const dateFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const shortFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

const atNoon = (day: string) => new Date(`${day}T12:00:00Z`);

/** '2026-12-12' -> 'samedi 12 décembre' */
export const frDate = (day: string): string => dateFmt.format(atNoon(day));

/** '2026-12-12' -> { weekday: 'sam.', day: '12', month: 'déc.' } */
export function frDateParts(day: string): { weekday: string; day: string; month: string } {
  const p = Object.fromEntries(shortFmt.formatToParts(atNoon(day)).map((x) => [x.type, x.value]));
  return { weekday: p.weekday ?? '', day: p.day ?? '', month: p.month ?? '' };
}

/** '12:00:00' ou '12:00' -> '12h00' ; '09:30' -> '9h30' */
export function frTime(slot: string): string {
  const [h, m] = slot.split(':');
  return `${Number(h)}h${m}`;
}

/** 'HH:MM:SS' -> 'HH:MM' */
export const hhmm = (slot: string): string => slot.slice(0, 5);

export const frParty = (n: number): string => `${n} ${n > 1 ? 'personnes' : 'personne'}`;
