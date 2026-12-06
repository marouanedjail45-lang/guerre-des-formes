// Validation d'une demande de réservation, partagée par le formulaire et la fonction `reserve`.
// Les règles métier (horaires, capacité, délais) restent dans create_reservation (SQL).

export interface ReserveInput {
  day: string;
  slot: string;
  party: number;
  name: string;
  email: string;
  phone: string;
  note: string;
  consent: true;
  /** Champ piège : toujours vide pour un humain. */
  website: '';
}

export type ReserveField = 'day' | 'slot' | 'party' | 'name' | 'email' | 'phone' | 'note' | 'consent';

export type Validation =
  | { ok: true; value: ReserveInput }
  | { ok: false; field?: ReserveField; message: string }
  | { ok: false; bot: true };

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Heure réelle HH:MM ou HH:MM:SS (25:99 refusé). */
export const SLOT_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const NOTE_MAX = 500;

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
/** Date réelle au format AAAA-MM-JJ (2026-02-30 est refusé : on vérifie l'aller-retour). */
const isRealDate = (day: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const d = new Date(`${day}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === day;
};
const fail = (field: ReserveField, message: string): Validation => ({ ok: false, field, message });

export function validateReserveInput(input: unknown): Validation {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, message: 'Requête invalide.' };
  const o = input as Record<string, unknown>;

  if (o.website !== undefined && o.website !== '') return { ok: false, bot: true };

  const day = str(o.day);
  const slot = str(o.slot);
  const name = str(o.name).replace(/\s+/g, ' ');
  const email = str(o.email);
  const phone = str(o.phone);
  const note = str(o.note);
  const party = o.party;

  if (!isRealDate(day)) return fail('day', 'Choisissez une date.');
  if (!SLOT_RE.test(slot)) return fail('slot', 'Choisissez une heure.');
  if (typeof party !== 'number' || !Number.isInteger(party) || party < 1 || party > 99) return fail('party', 'Nombre de personnes invalide.');
  if (name.length < 2 || name.length > 100) return fail('name', 'Merci d’indiquer votre prénom et votre nom.');
  if (email.length > 254 || !EMAIL_RE.test(email)) return fail('email', 'Vérifiez votre adresse e-mail.');
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15 || !/^\+?[\d\s.\-()]+$/.test(phone)) {
    return fail('phone', 'Vérifiez votre numéro de téléphone (10 chiffres).');
  }
  if (note.length > NOTE_MAX) return fail('note', `Votre message est trop long (${NOTE_MAX} caractères maximum).`);
  if (o.consent !== true) return fail('consent', 'Merci d’accepter l’utilisation de vos coordonnées pour cette réservation.');

  return { ok: true, value: { day, slot: slot.slice(0, 5), party, name, email, phone, note, consent: true, website: '' } };
}
