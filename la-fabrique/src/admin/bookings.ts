// Logique pure de l'espace gérant (réservations, couverts, fermetures), testée par vitest.
import { windowsFor } from '../lib/schedule';
import { frDate } from '../../supabase/functions/_shared/format.ts';
import { EMAIL_RE } from '../../supabase/functions/_shared/validation.ts';

export type BookingService = 'brunch' | 'soir';
export type Status = 'confirmed' | 'cancelled' | 'arrived' | 'no_show';

/** Ligne de `reservations` telle que lue par le gérant. */
export interface Booking {
  id: string;
  day: string;
  slot: string; // 'HH:MM:SS'
  service: BookingService;
  party: number;
  name: string;
  email: string;
  phone: string | null;
  note: string | null;
  status: Status;
  source: string;
}

export interface Closure {
  id?: number;
  day: string;
  service: BookingService | null;
  reason?: string | null;
}

export const SERVICE_LABELS: Record<BookingService, string> = { brunch: 'Brunch', soir: 'Le soir' };

export const addDays = (date: string, n: number): string => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Une table occupe des places tant qu'elle est attendue ou arrivée. */
export const counts = (r: Pick<Booking, 'status'>): boolean => r.status === 'confirmed' || r.status === 'arrived';

export const coversTotal = (rows: Pick<Booking, 'status' | 'party'>[]): number =>
  rows.reduce((n, r) => n + (counts(r) ? r.party : 0), 0);

export const coversLabel = (n: number, capacity: number): string => `${n} / ${capacity} couvert${n > 1 ? 's' : ''}`;

/** Les tables encore attendues ou arrivées d'abord (par heure), puis annulées / pas venues. */
const byTime = (a: Booking, b: Booking) =>
  Number(!counts(a)) - Number(!counts(b)) || a.slot.localeCompare(b.slot) || a.name.localeCompare(b.name, 'fr');

/** Services du jour (ouverts selon les horaires, ou avec des réservations), dans l'ordre de la journée. */
export function byService(day: string, rows: Booking[]): { service: BookingService; label: string; rows: Booking[]; covers: number }[] {
  const open = new Set(windowsFor(day).map((w) => w.service));
  return (['brunch', 'soir'] as const)
    .filter((s) => open.has(s) || rows.some((r) => r.service === s))
    .map((service) => {
      const list = rows.filter((r) => r.service === service).sort(byTime);
      return { service, label: SERVICE_LABELS[service], rows: list, covers: coversTotal(list) };
    });
}

export function groupByDay(rows: Booking[]): { day: string; rows: Booking[] }[] {
  const days = [...new Set(rows.map((r) => r.day))].sort();
  return days.map((day) => ({ day, rows: rows.filter((r) => r.day === day).sort(byTime) }));
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** 'Samedi 12 décembre, le soir' / 'Jeudi 24 décembre, toute la journée' */
export function closureLabel(c: Pick<Closure, 'day' | 'service'>): string {
  const when = c.service === 'brunch' ? 'le brunch' : c.service === 'soir' ? 'le soir' : 'toute la journée';
  return `${capitalize(frDate(c.day))}, ${when}`;
}

export interface PhoneBooking {
  day: string;
  slot: string;
  party: number;
  name: string;
  phone: string;
  email: string;
  note: string;
}
export type PhoneField = keyof PhoneBooking;
export type PhoneValidation = { ok: true; value: PhoneBooking } | { ok: false; field: PhoneField; message: string };

/** Réservation prise au téléphone : nom, jour, heure, couverts ; téléphone et e-mail facultatifs mais vérifiés. */
export function validatePhoneBooking(input: PhoneBooking, maxParty: number): PhoneValidation {
  const v = {
    day: input.day.trim(),
    slot: input.slot.trim(),
    party: input.party,
    name: input.name.trim().replace(/\s+/g, ' '),
    phone: input.phone.trim(),
    email: input.email.trim(),
    note: input.note.trim(),
  };
  const fail = (field: PhoneField, message: string): PhoneValidation => ({ ok: false, field, message });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.day)) return fail('day', 'Choisissez le jour.');
  if (!/^\d{2}:\d{2}$/.test(v.slot)) return fail('slot', 'Choisissez l’heure.');
  if (!Number.isInteger(v.party) || v.party < 1) return fail('party', 'Nombre de personnes invalide.');
  if (v.party > maxParty) return fail('party', `Au-delà de ${maxParty} personnes : augmentez la taille max dans Réglages.`);
  if (v.name.length < 2) return fail('name', 'Indiquez le nom du client.');
  const digits = v.phone.replace(/\D/g, '');
  if (v.phone && (digits.length < 10 || digits.length > 15)) return fail('phone', 'Numéro de téléphone incomplet (10 chiffres).');
  if (v.email && !EMAIL_RE.test(v.email)) return fail('email', 'Adresse e-mail incorrecte (ou laissez vide).');
  if (v.note.length > 500) return fail('note', 'Note trop longue (500 caractères maximum).');
  return { ok: true, value: v };
}
