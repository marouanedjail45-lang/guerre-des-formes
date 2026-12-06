import { describe, it, expect } from 'vitest';
import { confirmationEmail, restaurantNotice, cancellationEmail, restaurantCancelNotice } from '../supabase/functions/_shared/emails.ts';
import { frDate, frTime, frParty } from '../supabase/functions/_shared/format.ts';
import { RESTAURANT } from '../supabase/functions/_shared/restaurant.ts';
import { BUSINESS } from '../src/lib/seo';

const r = {
  day: '2026-12-12',
  slot: '12:00:00',
  party: 2,
  name: 'Camille <Martin>',
  email: 'camille@example.fr',
  phone: '06 12 34 56 78',
  note: 'Allergie aux noix & chaise bébé',
};
const cancelUrl = 'https://lafabrique-saintetienne.fr/annulation?t=0b6c4f2e-1d7a-4c55-9a43-3f1e2d9c8b7a';

describe('formats français', () => {
  it('date, heure, couverts', () => {
    expect(frDate('2026-12-12')).toBe('samedi 12 décembre');
    expect(frDate('2027-01-01')).toBe('vendredi 1 janvier');
    expect(frTime('12:00:00')).toBe('12h00');
    expect(frTime('09:30')).toBe('9h30');
    expect(frParty(1)).toBe('1 personne');
    expect(frParty(2)).toBe('2 personnes');
  });
});

describe('e-mail de confirmation', () => {
  const m = confirmationEmail(r, cancelUrl);
  it('objet', () => expect(m.subject).toBe('Votre table est réservée · La Fabrique'));
  it('récapitulatif, adresse et lien d’annulation (html et texte)', () => {
    for (const body of [m.html, m.text]) {
      expect(body).toContain('samedi 12 décembre');
      expect(body).toContain('12h00');
      expect(body).toContain('2 personnes');
      expect(body).toContain('15 rue Honoré de Balzac');
      expect(body).toContain('42000 Saint-Étienne');
    }
    expect(m.html).toContain(`href="${cancelUrl}"`);
    expect(m.text).toContain(cancelUrl);
  });
  it('échappe les champs saisis par le client', () => {
    expect(m.html).not.toContain('<Martin>');
    expect(m.html).toContain('Camille &lt;Martin&gt;');
    expect(m.html).toContain('Allergie aux noix &amp; chaise bébé');
  });
});

describe('notification au restaurant', () => {
  const m = restaurantNotice(r);
  it('objet daté et coordonnées complètes', () => {
    expect(m.subject).toBe('Nouvelle réservation : samedi 12 décembre à 12h00, 2 personnes');
    for (const s of ['camille@example.fr', '06 12 34 56 78', 'Allergie aux noix &amp; chaise bébé', 'Camille &lt;Martin&gt;']) {
      expect(m.html).toContain(s);
    }
    expect(m.text).toContain('Allergie aux noix & chaise bébé');
  });
  it('sans note ni téléphone', () => {
    const m2 = restaurantNotice({ ...r, note: '', phone: '' });
    expect(m2.text).not.toContain('Note');
  });
});

describe('e-mail d’annulation', () => {
  it('objet et rappel du créneau', () => {
    const m = cancellationEmail({ ...r, party: 1 });
    expect(m.subject).toBe('Votre réservation est annulée · La Fabrique');
    expect(m.html).toContain('samedi 12 décembre');
    expect(m.text).toContain('1 personne');
  });
});

describe('adresse partagée', () => {
  it('les e-mails reprennent l’adresse du site', () => {
    expect(RESTAURANT.streetAddress).toBe(BUSINESS.streetAddress);
    expect(RESTAURANT.postalCode).toBe(BUSINESS.postalCode);
    expect(RESTAURANT.addressLocality).toBe(BUSINESS.addressLocality);
  });
});

describe('annulation : notification au restaurant', () => {
  const m = restaurantCancelNotice(r);
  it('objet « Annulation · date heure · couverts · nom »', () =>
    expect(m.subject).toBe('Annulation · samedi 12 décembre 12h00 · 2 personnes · Camille <Martin>'));
  it('récapitulatif et coordonnées, échappés en html', () => {
    for (const s of ['samedi 12 décembre', '12h00', '2 personnes', 'camille@example.fr', '06 12 34 56 78', 'Camille &lt;Martin&gt;']) {
      expect(m.html).toContain(s);
    }
    expect(m.html).not.toContain('<Martin>');
    expect(m.text).toContain('Annulation · samedi 12 décembre 12h00 · 2 personnes · Camille <Martin>');
    expect(m.text).toContain('camille@example.fr');
  });
  it('sans e-mail ni téléphone (réservation prise au téléphone)', () => {
    const m2 = restaurantCancelNotice({ ...r, email: '', phone: null });
    expect(m2.text).not.toContain('E-mail');
    expect(m2.text).not.toContain('Téléphone');
  });
});
