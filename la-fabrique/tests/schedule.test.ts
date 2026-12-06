import { describe, it, expect } from 'vitest';
import { windowsFor, slotsFor, openStatus, parisNow, OCCUPANCY_MIN, openWindows, bookableDay, type Closure } from '../src/lib/schedule';

describe('windowsFor', () => {
  it('closed on Monday', () => expect(windowsFor('2026-12-07')).toEqual([]));
  it('Tue-Fri coffee + soir', () =>
    expect(windowsFor('2026-12-08')).toEqual([
      { service: 'coffee', open: '16:00', close: '19:00' },
      { service: 'soir', open: '19:00', close: '22:30' },
    ]));
  it('weekend brunch + soir', () =>
    expect(windowsFor('2026-12-12')).toEqual([
      { service: 'brunch', open: '11:00', close: '15:00' },
      { service: 'soir', open: '17:00', close: '23:00' },
    ]));
});

describe('slotsFor', () => {
  it('brunch saturday', () =>
    expect(slotsFor('2026-12-12', 'brunch')).toEqual(['11:00', '11:30', '12:00', '12:30', '13:00', '13:30', '14:00']));
  it('soir tuesday ends 21:30', () => expect(slotsFor('2026-12-08', 'soir').at(-1)).toBe('21:30'));
  it('soir sunday 17:00..22:00', () => {
    const s = slotsFor('2026-12-13', 'soir');
    expect(s[0]).toBe('17:00');
    expect(s.at(-1)).toBe('22:00');
  });
  it('no brunch on weekday', () => expect(slotsFor('2026-12-08', 'brunch')).toEqual([]));
  it('occupancy', () => expect(OCCUPANCY_MIN).toEqual({ brunch: 90, soir: 120 }));
});

describe('openStatus', () => {
  it('coffee open', () =>
    expect(openStatus(new Date('2026-12-08T16:30:00+01:00'))).toEqual({ open: true, label: 'Ouvert · Coffee shop jusqu’à 19h' }));
  it('closed Sunday night', () =>
    expect(openStatus(new Date('2026-12-13T22:05:00Z'))).toEqual({ open: false, label: 'Fermé · Ouvre mardi à 16h' }));
  it('closed between brunch and soir', () =>
    expect(openStatus(new Date('2026-12-12T14:10:00Z'))).toMatchObject({ open: false, label: 'Fermé · Réouvre à 17h' }));
  it('brunch open', () =>
    expect(openStatus(new Date('2026-12-12T10:00:00Z'))).toMatchObject({ open: true, label: 'Ouvert · Brunch jusqu’à 15h' }));
  it('soir with half hour', () =>
    expect(openStatus(new Date('2026-12-08T19:30:00+01:00'))).toEqual({ open: true, label: 'Ouvert · Le soir jusqu’à 22h30' }));
  it('before first opening (Tue)', () =>
    expect(openStatus(new Date('2026-12-08T10:00:00+01:00'))).toEqual({ open: false, label: 'Fermé · Ouvre à 16h' }));
  it('before first opening (Sun 00:30)', () =>
    expect(openStatus(new Date('2026-12-13T00:30:00+01:00'))).toEqual({ open: false, label: 'Fermé · Ouvre à 11h' }));
  it('demain', () =>
    expect(openStatus(new Date('2026-12-07T12:00:00+01:00'))).toEqual({ open: false, label: 'Fermé · Ouvre demain à 16h' }));
});

describe('parisNow', () => {
  it('DST', () => expect(parisNow(new Date('2027-03-28T01:30:00Z')).time).toBe('03:30'));
  it('winter', () => expect(parisNow(new Date('2026-12-08T15:30:00Z'))).toEqual({ date: '2026-12-08', time: '16:30' }));
});

describe('fermetures exceptionnelles', () => {
  const TUE = '2026-12-08';
  const SAT = '2026-12-12';
  const full = (day: string): Closure => ({ day, service: null });

  it('openWindows : journée entière fermée → aucun service, café compris', () => {
    expect(openWindows(TUE, [full(TUE)])).toEqual([]);
  });
  it('openWindows : seul le service fermé disparaît, le café reste', () => {
    expect(openWindows(TUE, [{ day: TUE, service: 'soir' }])).toEqual([{ service: 'coffee', open: '16:00', close: '19:00' }]);
    expect(openWindows(SAT, [{ day: SAT, service: 'brunch' }]).map((w) => w.service)).toEqual(['soir']);
  });
  it('openWindows : une fermeture d’un autre jour ne change rien', () => {
    expect(openWindows(TUE, [full('2026-12-09')])).toEqual(windowsFor(TUE));
  });

  it('statut : « Fermé aujourd’hui » si la journée est fermée', () =>
    expect(openStatus(new Date('2026-12-08T16:30:00+01:00'), [full(TUE)])).toEqual({ open: false, label: 'Fermé aujourd’hui' }));
  it('statut : service du soir fermé → pas « Ouvert » à 20h', () =>
    expect(openStatus(new Date('2026-12-08T20:00:00+01:00'), [{ day: TUE, service: 'soir' }])).toEqual({
      open: false,
      label: 'Fermé · Ouvre demain à 16h',
    }));
  it('statut : service du soir fermé → le café reste ouvert, sans annoncer le soir', () =>
    expect(openStatus(new Date('2026-12-08T16:30:00+01:00'), [{ day: TUE, service: 'soir' }])).toEqual({
      open: true,
      label: 'Ouvert · Coffee shop jusqu’à 19h',
    }));
  it('statut : brunch fermé → « Ouvre à 17h » le samedi matin', () =>
    expect(openStatus(new Date('2026-12-12T10:00:00+01:00'), [{ day: SAT, service: 'brunch' }])).toEqual({
      open: false,
      label: 'Fermé · Ouvre à 17h',
    }));
  it('statut : le prochain jour ouvert saute les jours fermés', () =>
    expect(openStatus(new Date('2026-12-07T12:00:00+01:00'), [full(TUE)])).toEqual({ open: false, label: 'Fermé · Ouvre mercredi à 16h' }));
  it('statut : sans fermeture, inchangé', () =>
    expect(openStatus(new Date('2026-12-08T20:00:00+01:00'), [])).toEqual(openStatus(new Date('2026-12-08T20:00:00+01:00'))));

  it('bookableDay : lundi non, mardi oui, journée fermée non', () => {
    expect(bookableDay('2026-12-07')).toBe(false);
    expect(bookableDay(TUE)).toBe(true);
    expect(bookableDay(TUE, [full(TUE)])).toBe(false);
  });
  it('bookableDay : mardi soir fermé → plus rien à réserver (le café ne se réserve pas)', () =>
    expect(bookableDay(TUE, [{ day: TUE, service: 'soir' }])).toBe(false));
  it('bookableDay : samedi, un seul des deux services fermé → réservable ; les deux → non', () => {
    expect(bookableDay(SAT, [{ day: SAT, service: 'brunch' }])).toBe(true);
    expect(bookableDay(SAT, [{ day: SAT, service: 'brunch' }, { day: SAT, service: 'soir' }])).toBe(false);
  });
});
