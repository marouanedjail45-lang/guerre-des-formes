import { describe, it, expect } from 'vitest';
import { windowsFor, slotsFor, openStatus, parisNow, OCCUPANCY_MIN } from '../src/lib/schedule';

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
