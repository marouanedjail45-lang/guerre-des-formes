import { describe, it, expect } from 'vitest';
import { weekHours, momentSummary, defaultMoment, fmtRange } from '../src/lib/hours';

// Heures de Paris en décembre = UTC+1.
const paris = (iso: string) => new Date(`${iso}+01:00`);

describe('horaires affichés', () => {
  it('semaine du lundi au dimanche, lundi fermé', () => {
    const w = weekHours();
    expect(w.map((d) => d.day)).toEqual(['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']);
    expect(w[0].windows).toEqual([]);
    expect(w[1].windows.map((x) => x.service)).toEqual(['coffee', 'soir']);
    expect(w[5].windows.map((x) => x.service)).toEqual(['brunch', 'soir']);
  });

  it('fmtRange', () => {
    expect(fmtRange('16:00', '22:30')).toBe('16h – 22h30');
  });

  it('résumés par moment (jours regroupés)', () => {
    expect(momentSummary('brunch')).toEqual([{ days: 'Samedi et dimanche', hours: '11h – 15h' }]);
    expect(momentSummary('coffee')).toEqual([{ days: 'Du mardi au vendredi', hours: '16h – 19h' }]);
    expect(momentSummary('soir')).toEqual([
      { days: 'Du mardi au vendredi', hours: '19h – 22h30' },
      { days: 'Samedi et dimanche', hours: '17h – 23h' },
    ]);
  });
});

describe('onglet de carte par défaut', () => {
  it('le moment ouvert en ce moment', () => {
    expect(defaultMoment(paris('2026-12-08T17:00:00'))).toBe('coffee'); // mardi
    expect(defaultMoment(paris('2026-12-08T20:00:00'))).toBe('soir');
    expect(defaultMoment(paris('2026-12-12T12:00:00'))).toBe('brunch'); // samedi
    expect(defaultMoment(paris('2026-12-12T18:00:00'))).toBe('soir');
  });
  it('fermé : brunch le week-end, le soir sinon', () => {
    expect(defaultMoment(paris('2026-12-13T09:00:00'))).toBe('brunch'); // dimanche matin
    expect(defaultMoment(paris('2026-12-12T16:00:00'))).toBe('brunch'); // samedi entre deux
    expect(defaultMoment(paris('2026-12-07T12:00:00'))).toBe('soir'); // lundi
    expect(defaultMoment(paris('2026-12-09T10:00:00'))).toBe('soir'); // mercredi matin
  });
});
