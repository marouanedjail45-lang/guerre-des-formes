import { describe, it, expect } from 'vitest';
import { validateReserveInput } from '../supabase/functions/_shared/validation.ts';

const ok = {
  day: '2026-12-12',
  slot: '12:00',
  party: 2,
  name: '  Camille Martin ',
  email: 'camille@example.fr',
  phone: '06 12 34 56 78',
  note: '',
  consent: true,
  website: '',
};

describe('validateReserveInput', () => {
  it('accepte une demande complète et nettoie les champs', () => {
    const v = validateReserveInput(ok);
    expect(v).toEqual({ ok: true, value: { ...ok, name: 'Camille Martin', note: '' } });
  });

  it('accepte HH:MM:SS et un téléphone international', () => {
    const v = validateReserveInput({ ...ok, slot: '19:30:00', phone: '+33 6 12 34 56 78' });
    expect(v.ok && v.value.slot).toBe('19:30');
  });

  it('honeypot rempli : signalé comme robot', () => {
    expect(validateReserveInput({ ...ok, website: 'http://spam.example' })).toEqual({ ok: false, bot: true });
  });

  it.each([
    [{ email: 'pas-un-mail' }, 'email', 'Vérifiez votre adresse e-mail.'],
    [{ email: 'a@b' }, 'email', 'Vérifiez votre adresse e-mail.'],
    [{ phone: '06 12 34' }, 'phone', 'Vérifiez votre numéro de téléphone (10 chiffres).'],
    [{ name: ' ' }, 'name', 'Merci d’indiquer votre prénom et votre nom.'],
    [{ consent: false }, 'consent', 'Merci d’accepter l’utilisation de vos coordonnées pour cette réservation.'],
    [{ day: '12/12/2026' }, 'day', 'Choisissez une date.'],
    [{ slot: '' }, 'slot', 'Choisissez une heure.'],
    [{ party: 0 }, 'party', 'Nombre de personnes invalide.'],
    [{ party: 2.5 }, 'party', 'Nombre de personnes invalide.'],
    [{ note: 'x'.repeat(501) }, 'note', 'Votre message est trop long (500 caractères maximum).'],
  ])('%o refusé', (patch, field, message) => {
    expect(validateReserveInput({ ...ok, ...patch })).toEqual({ ok: false, field, message });
  });

  it('refuse un corps qui n’est pas un objet', () => {
    expect(validateReserveInput(null)).toMatchObject({ ok: false, message: 'Requête invalide.' });
    expect(validateReserveInput('x')).toMatchObject({ ok: false });
  });
});
