import { describe, it, expect, vi } from 'vitest';
import { handleReserve, handleCancel, type DbError, type OutgoingEmail } from '../supabase/functions/_shared/handlers.ts';
import { createRateLimiter } from '../supabase/functions/_shared/rate-limit.ts';

const SITE = 'https://lafabrique-saintetienne.fr';
const ID = '11111111-1111-4111-8111-111111111111';
const TOKEN = '22222222-2222-4222-8222-222222222222';

const body = {
  day: '2026-12-12',
  slot: '12:00',
  party: 2,
  name: 'Camille Martin',
  email: 'camille@example.fr',
  phone: '06 12 34 56 78',
  note: '',
  consent: true,
  website: '',
};

type RpcResult = { data: unknown; error: DbError | null };

function deps(sendEmail = vi.fn(async (_m: OutgoingEmail) => {})) {
  const rpc = vi.fn(async (fn: string, _args: Record<string, unknown>): Promise<RpcResult> => {
    if (fn === 'create_reservation') return { data: [{ id: ID, cancel_token: TOKEN }], error: null };
    if (fn === 'cancel_reservation') return { data: [{ id: ID, day: '2026-12-12', slot: '12:00:00', already: false }], error: null };
    throw new Error(fn);
  });
  const d = {
    db: {
      rpc,
      reservation: vi.fn(async () => ({ day: '2026-12-12', slot: '12:00:00', party: 2, name: 'Camille Martin', email: 'camille@example.fr', phone: '', note: '' })),
    },
    sendEmail,
    env: { SITE_URL: SITE, RESTAURANT_EMAIL: 'resto@example.fr' },
    limiter: createRateLimiter(5, 3_600_000),
    log: vi.fn((_m: string, _e?: Record<string, unknown>) => {}),
  };
  return d;
}

const post = (path: string, data: unknown, headers: Record<string, string> = {}) =>
  new Request(`https://x.supabase.co/functions/v1/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: SITE, 'x-forwarded-for': '1.2.3.4', ...headers },
    body: typeof data === 'string' ? data : JSON.stringify(data),
  });

describe('handleReserve', () => {
  it('crée la réservation, envoie les deux e-mails, renvoie l’id', async () => {
    const d = deps();
    const res = await handleReserve(post('reserve', body), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, id: ID, emailed: true });
    expect(d.db.rpc).toHaveBeenCalledWith('create_reservation', {
      p_day: '2026-12-12', p_slot: '12:00', p_party: 2, p_name: 'Camille Martin',
      p_email: 'camille@example.fr', p_phone: '06 12 34 56 78', p_note: '', p_source: 'web',
    });
    expect(d.sendEmail).toHaveBeenCalledTimes(2);
    const [client, resto] = d.sendEmail.mock.calls.map((c) => c[0]);
    expect(client.to).toBe('camille@example.fr');
    expect(client.html).toContain(`${SITE}/annulation?t=${TOKEN}`);
    expect(resto.to).toBe('resto@example.fr');
    expect(resto.replyTo).toBe('camille@example.fr');
    expect(res.headers.get('access-control-allow-origin')).toBe(SITE);
  });

  it('ne journalise jamais les données personnelles', async () => {
    const d = deps(vi.fn(async (_m: OutgoingEmail) => { throw new Error('resend down'); }));
    const res = await handleReserve(post('reserve', body), d);
    expect(res.status).toBe(200); // l'échec d'e-mail n'annule pas la réservation
    expect((await res.json()).emailed).toBe(false); // le site prévient le client qu'aucun e-mail ne part
    const logged = JSON.stringify(d.log.mock.calls);
    expect(logged).toContain(ID);
    expect(logged).not.toMatch(/camille|Martin|06 12/i);
  });

  it('honeypot : 200 silencieux sans réserver', async () => {
    const d = deps();
    const res = await handleReserve(post('reserve', { ...body, website: 'spam' }), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(d.db.rpc).not.toHaveBeenCalled();
    expect(d.sendEmail).not.toHaveBeenCalled();
  });

  it('validation : 400 avec le message français', async () => {
    const d = deps();
    const res = await handleReserve(post('reserve', { ...body, email: 'nope' }), d);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, message: 'Vérifiez votre adresse e-mail.' });
  });

  it('heure impossible (25:99) : 400 sans appeler la base', async () => {
    const d = deps();
    const res = await handleReserve(post('reserve', { ...body, slot: '25:99' }), d);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, message: 'Choisissez une heure.' });
    expect(d.db.rpc).not.toHaveBeenCalled();
  });

  it('JSON illisible : 400', async () => {
    const res = await handleReserve(post('reserve', '{oups'), deps());
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, message: 'Requête invalide.' });
  });

  it('erreur métier SQL (P0001) : 409 avec le message de la base', async () => {
    const d = deps();
    d.db.rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'Plus assez de places à cette heure.' } });
    const res = await handleReserve(post('reserve', body), d);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ ok: false, message: 'Plus assez de places à cette heure.' });
    expect(d.sendEmail).not.toHaveBeenCalled();
  });

  it('erreur inattendue : 500 générique, détail seulement dans les logs', async () => {
    const d = deps();
    d.db.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'permission denied for function' } });
    const res = await handleReserve(post('reserve', body), d);
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.ok).toBe(false);
    expect(json.message).toMatch(/^Un souci technique/);
    expect(json.message).not.toContain('permission');
    expect(JSON.stringify(d.log.mock.calls)).toContain('42501');
  });

  it('limite de fréquence : 429 au 6e essai depuis la même IP', async () => {
    const d = deps();
    for (let i = 0; i < 5; i++) expect((await handleReserve(post('reserve', body), d)).status).toBe(200);
    const res = await handleReserve(post('reserve', body), d);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ ok: false, message: 'Trop de tentatives, réessayez dans un moment.' });
    expect((await handleReserve(post('reserve', body, { 'x-forwarded-for': '9.9.9.9' }), d)).status).toBe(200);
  });

  it('CORS : préflight, localhost autorisé, origine inconnue non reflétée', async () => {
    const pre = await handleReserve(new Request('https://x/functions/v1/reserve', { method: 'OPTIONS', headers: { origin: 'http://localhost:4321' } }), deps());
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-origin')).toBe('http://localhost:4321');
    expect(pre.headers.get('access-control-allow-headers')).toMatch(/apikey/);
    const evil = await handleReserve(post('reserve', body, { origin: 'https://evil.example' }), deps());
    expect(evil.headers.get('access-control-allow-origin')).toBe(SITE);
  });

  it('méthode GET : 405', async () => {
    const res = await handleReserve(new Request('https://x/functions/v1/reserve'), deps());
    expect(res.status).toBe(405);
  });
});

describe('handleCancel', () => {
  it('annule et envoie l’e-mail d’annulation', async () => {
    const d = deps();
    const res = await handleCancel(post('cancel', { token: TOKEN }), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, already: false });
    expect(d.db.rpc).toHaveBeenCalledWith('cancel_reservation', { p_token: TOKEN });
    expect(d.sendEmail).toHaveBeenCalledTimes(2); // client + restaurant (test suivant)
    const msg = d.sendEmail.mock.calls[0][0];
    expect(msg.to).toBe('camille@example.fr');
    expect(msg.subject).toBe('Votre réservation est annulée · La Fabrique');
  });

  it('prévient aussi le restaurant quand RESTAURANT_EMAIL est réglé', async () => {
    const d = deps();
    await handleCancel(post('cancel', { token: TOKEN }), d);
    expect(d.sendEmail).toHaveBeenCalledTimes(2);
    const resto = d.sendEmail.mock.calls[1][0];
    expect(resto.to).toBe('resto@example.fr');
    expect(resto.subject).toBe('Annulation · samedi 12 décembre 12h00 · 2 personnes · Camille Martin');
  });

  it('sans RESTAURANT_EMAIL : seulement le client', async () => {
    const d = deps();
    d.env.RESTAURANT_EMAIL = undefined as unknown as string;
    await handleCancel(post('cancel', { token: TOKEN }), d);
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.sendEmail.mock.calls[0][0].to).toBe('camille@example.fr');
  });

  it('réservation sans e-mail (téléphone) : seul le restaurant est prévenu', async () => {
    const d = deps();
    d.db.reservation.mockResolvedValueOnce({ day: '2026-12-12', slot: '12:00:00', party: 2, name: 'Camille Martin', email: '', phone: '', note: '' });
    await handleCancel(post('cancel', { token: TOKEN }), d);
    expect(d.sendEmail.mock.calls.map((c) => c[0].to)).toEqual(['resto@example.fr']);
  });

  it('lecture de la réservation en échec après annulation : 200 quand même, sans données perso dans les logs', async () => {
    const d = deps();
    d.db.reservation.mockRejectedValueOnce(new Error('lecture réservation : 42501'));
    const res = await handleCancel(post('cancel', { token: TOKEN }), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, already: false });
    expect(d.sendEmail).not.toHaveBeenCalled();
    const logged = JSON.stringify(d.log.mock.calls);
    expect(logged).toContain(ID);
    expect(logged).toContain('42501');
  });

  it('e-mails en échec après annulation : 200 quand même', async () => {
    const d = deps(vi.fn(async (_m: OutgoingEmail) => { throw new Error('resend down'); }));
    const res = await handleCancel(post('cancel', { token: TOKEN }), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, already: false });
    expect(JSON.stringify(d.log.mock.calls)).not.toMatch(/camille|Martin/i);
  });

  it('déjà annulée : pas de second e-mail', async () => {
    const d = deps();
    d.db.rpc.mockResolvedValueOnce({ data: [{ id: ID, day: '2026-12-12', slot: '12:00:00', already: true }], error: null });
    const res = await handleCancel(post('cancel', { token: TOKEN }), d);
    expect(await res.json()).toEqual({ ok: true, already: true });
    expect(d.sendEmail).not.toHaveBeenCalled();
  });

  it('jeton mal formé : 400 ; jeton inconnu : 409', async () => {
    const bad = await handleCancel(post('cancel', { token: 'abc' }), deps());
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ ok: false, message: 'Lien d’annulation invalide.' });
    const d = deps();
    d.db.rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'Lien d’annulation invalide.' } });
    const unknown = await handleCancel(post('cancel', { token: TOKEN }), d);
    expect(unknown.status).toBe(409);
  });
});
