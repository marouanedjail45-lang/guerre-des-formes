import { describe, it, expect, vi } from 'vitest';
import { createBookingClient } from '../src/lib/booking-client';

const cfg = { url: 'https://abc.supabase.co', anonKey: 'anon-key' };
const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

const input = {
  day: '2026-12-12', slot: '12:00', party: 2, name: 'Camille Martin', email: 'camille@example.fr',
  phone: '0612345678', note: '', consent: true as const, website: '' as const,
};

describe('booking-client', () => {
  it('getAvailability appelle la RPC et normalise les heures', async () => {
    const fetch = vi.fn(async () => json(200, [{ service: 'brunch', slot: '11:00:00', remaining: 16 }]));
    const c = createBookingClient({ ...cfg, fetch });
    expect(await c.getAvailability('2026-12-12', 2)).toEqual([{ service: 'brunch', slot: '11:00', remaining: 16 }]);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://abc.supabase.co/rest/v1/rpc/get_availability');
    expect(JSON.parse(String(init.body))).toEqual({ p_day: '2026-12-12', p_party: 2 });
    expect((init.headers as Record<string, string>).apikey).toBe('anon-key');
  });

  it('getAvailability lève une erreur si la RPC échoue', async () => {
    const c = createBookingClient({ ...cfg, fetch: vi.fn(async () => json(500, { message: 'x' })) });
    await expect(c.getAvailability('2026-12-12', 2)).rejects.toThrow();
  });

  it('reserve : confirmation non envoyée signalée (emailed: false)', async () => {
    const c = createBookingClient({ ...cfg, fetch: vi.fn(async () => json(200, { ok: true, id: 'abc', emailed: false })) });
    expect(await c.reserve(input)).toEqual({ ok: true, id: 'abc', emailed: false });
  });

  it('reserve : succès', async () => {
    const fetch = vi.fn(async () => json(200, { ok: true, id: 'abc' }));
    const c = createBookingClient({ ...cfg, fetch });
    expect(await c.reserve(input)).toEqual({ ok: true, id: 'abc', emailed: true });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://abc.supabase.co/functions/v1/reserve');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer anon-key');
  });

  it('reserve : un 409 devient { ok:false, message }', async () => {
    const c = createBookingClient({ ...cfg, fetch: vi.fn(async () => json(409, { ok: false, message: 'Plus assez de places à cette heure.' })) });
    expect(await c.reserve(input)).toEqual({ ok: false, status: 409, message: 'Plus assez de places à cette heure.' });
  });

  it('reserve : réseau coupé ou réponse illisible → message générique', async () => {
    const down = createBookingClient({ ...cfg, fetch: vi.fn(async () => { throw new TypeError('Failed to fetch'); }) });
    expect(await down.reserve(input)).toMatchObject({ ok: false, message: expect.stringMatching(/connexion/) });
    const html = createBookingClient({ ...cfg, fetch: vi.fn(async () => new Response('<html>', { status: 502 })) });
    expect(await html.reserve(input)).toMatchObject({ ok: false, message: expect.stringMatching(/^Un souci technique/) });
  });

  it('cancel', async () => {
    const fetch = vi.fn(async () => json(200, { ok: true, already: true }));
    const c = createBookingClient({ ...cfg, fetch });
    expect(await c.cancel('tok')).toEqual({ ok: true, already: true });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://abc.supabase.co/functions/v1/cancel');
    expect(JSON.parse(String(init.body))).toEqual({ token: 'tok' });
    const bad = createBookingClient({ ...cfg, fetch: vi.fn(async () => json(409, { ok: false, message: 'Lien d’annulation invalide.' })) });
    expect(await bad.cancel('tok')).toEqual({ ok: false, status: 409, message: 'Lien d’annulation invalide.' });
  });
  it('getMaxParty lit get_public_settings, null si indisponible', async () => {
    const fetch = vi.fn(async () => json(200, [{ max_party: 6 }]));
    expect(await createBookingClient({ ...cfg, fetch }).getMaxParty()).toBe(6);
    const [url] = fetch.mock.calls[0] as unknown as [string];
    expect(url).toBe('https://abc.supabase.co/rest/v1/rpc/get_public_settings');
    expect(await createBookingClient({ ...cfg, fetch: vi.fn(async () => json(404, {})) }).getMaxParty()).toBeNull();
    expect(await createBookingClient({ ...cfg, fetch: vi.fn(async () => json(200, [])) }).getMaxParty()).toBeNull();
    expect(await createBookingClient({ ...cfg, fetch: vi.fn(async () => json(200, [{ max_party: 0 }])) }).getMaxParty()).toBeNull();
    const down = createBookingClient({ ...cfg, fetch: vi.fn(async () => { throw new TypeError('x'); }) });
    expect(await down.getMaxParty()).toBeNull();
  });

  it('getClosures lit jour et service (jamais le motif) sur la période', async () => {
    const fetch = vi.fn(async () => json(200, [{ day: '2026-12-24', service: null }, { day: '2026-12-26', service: 'soir' }]));
    const c = createBookingClient({ ...cfg, fetch });
    expect(await c.getClosures('2026-12-06', '2027-02-04')).toEqual([
      { day: '2026-12-24', service: null },
      { day: '2026-12-26', service: 'soir' },
    ]);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://abc.supabase.co/rest/v1/closures?select=day,service&day=gte.2026-12-06&day=lte.2027-02-04');
    expect(init.method ?? 'GET').toBe('GET');
    expect((init.headers as Record<string, string>).apikey).toBe('anon-key');
  });

  it('getClosures : en cas d’échec, aucune fermeture (le site reste utilisable)', async () => {
    expect(await createBookingClient({ ...cfg, fetch: vi.fn(async () => json(401, {})) }).getClosures('2026-12-06', '2027-02-04')).toEqual([]);
    expect(await createBookingClient({ ...cfg, fetch: vi.fn(async () => { throw new TypeError('offline'); }) }).getClosures('a', 'b')).toEqual([]);
    expect(await createBookingClient({ ...cfg, fetch: vi.fn(async () => json(200, [{ day: 1 }, { day: '2026-12-24', service: 'x' }])) }).getClosures('a', 'b')).toEqual([]);
  });

  it('getClosures : une seule requête pour la même période (statut + formulaire)', async () => {
    const fetch = vi.fn(async () => json(200, []));
    const c = createBookingClient({ ...cfg, fetch });
    await Promise.all([c.getClosures('2026-12-06', '2027-02-04'), c.getClosures('2026-12-06', '2027-02-04')]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
