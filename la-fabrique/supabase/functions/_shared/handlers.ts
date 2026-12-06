// Logique des fonctions `reserve` et `cancel`, indépendante de Deno : les dépendances
// (base, e-mail, journal) sont injectées, ce qui permet de tester avec vitest.
// Données personnelles : jamais journalisées, seul l'identifiant de réservation l'est.
import { corsHeaders } from './cors.ts';
import { cancellationEmail, confirmationEmail, restaurantCancelNotice, restaurantNotice, type Email, type ReservationInfo } from './emails.ts';
import type { RateLimiter } from './rate-limit.ts';
import { validateReserveInput } from './validation.ts';

export interface DbError {
  code?: string;
  message: string;
}
export interface Db {
  /** Même forme que supabase-js : `client.rpc(fn, args)`. */
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: DbError | null }>;
  /** Coordonnées d'une réservation (pour l'e-mail d'annulation). */
  reservation(id: string): Promise<ReservationInfo | null>;
}
export interface OutgoingEmail extends Email {
  to: string;
  replyTo?: string;
}
export interface Deps {
  db: Db;
  sendEmail(msg: OutgoingEmail): Promise<void>;
  env: { SITE_URL: string; RESTAURANT_EMAIL?: string };
  limiter: RateLimiter;
  log(message: string, extra?: Record<string, unknown>): void;
}

export const MESSAGES = {
  invalid: 'Requête invalide.',
  tooMany: 'Trop de tentatives, réessayez dans un moment.',
  server: 'Un souci technique nous empêche d’enregistrer votre demande. Réessayez dans un instant ou appelez-nous.',
  badToken: 'Lien d’annulation invalide.',
} as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function clientIp(req: Request): string {
  return (
    req.headers.get('cf-connecting-ip') ??
    req.headers.get('x-real-ip') ??
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'inconnue'
  );
}

/** Préambule commun : CORS, préflight, méthode, limite de fréquence, lecture du JSON. */
async function prelude(
  req: Request,
  deps: Deps,
): Promise<{ reply: (status: number, body: unknown) => Response; early?: Response; body?: unknown }> {
  const headers = { ...corsHeaders(req.headers.get('origin'), deps.env.SITE_URL), 'content-type': 'application/json; charset=utf-8' };
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });

  if (req.method === 'OPTIONS') return { reply, early: new Response(null, { status: 204, headers }) };
  if (req.method !== 'POST') return { reply, early: reply(405, { ok: false, message: MESSAGES.invalid }) };
  if (!deps.limiter.hit(clientIp(req))) return { reply, early: reply(429, { ok: false, message: MESSAGES.tooMany }) };

  try {
    return { reply, body: await req.json() };
  } catch {
    return { reply, early: reply(400, { ok: false, message: MESSAGES.invalid }) };
  }
}

/** P0001 = erreur métier levée par nos fonctions SQL (message français pour le client). */
function dbFailure(error: DbError, reply: (s: number, b: unknown) => Response, deps: Deps, where: string): Response {
  if (error.code === 'P0001') return reply(409, { ok: false, message: error.message });
  deps.log(`${where} : erreur base`, { code: error.code ?? null, message: error.message });
  return reply(500, { ok: false, message: MESSAGES.server });
}

const firstRow = <T>(data: unknown): T | undefined => (Array.isArray(data) ? (data[0] as T | undefined) : (data as T | undefined));

/** Envoie les e-mails ; renvoie, pour chacun, s'il est parti. */
async function sendAll(deps: Deps, id: string, messages: OutgoingEmail[]): Promise<boolean[]> {
  const results = await Promise.allSettled(messages.map((m) => deps.sendEmail(m)));
  results.forEach((r, i) => {
    if (r.status === 'rejected') {
      deps.log('e-mail non envoyé', { reservation: id, email: i, error: String((r.reason as Error)?.message ?? r.reason) });
    }
  });
  return results.map((r) => r.status === 'fulfilled');
}

export async function handleReserve(req: Request, deps: Deps): Promise<Response> {
  const { reply, early, body } = await prelude(req, deps);
  if (early) return early;

  const v = validateReserveInput(body);
  if (!v.ok) {
    // Robot (champ piège rempli) : on répond comme si tout allait bien, sans rien enregistrer.
    if ('bot' in v) return reply(200, { ok: true });
    return reply(400, { ok: false, message: v.message });
  }
  const r = v.value;

  try {
    const { data, error } = await deps.db.rpc('create_reservation', {
      p_day: r.day,
      p_slot: r.slot,
      p_party: r.party,
      p_name: r.name,
      p_email: r.email,
      p_phone: r.phone,
      p_note: r.note,
      p_source: 'web',
    });
    if (error) return dbFailure(error, reply, deps, 'reserve');
    const row = firstRow<{ id: string; cancel_token: string }>(data);
    if (!row) throw new Error('create_reservation sans résultat');

    deps.log('réservation créée', { reservation: row.id });
    const cancelUrl = `${deps.env.SITE_URL.replace(/\/$/, '')}/annulation?t=${row.cancel_token}`;
    const messages: OutgoingEmail[] = [{ to: r.email, ...confirmationEmail(r, cancelUrl) }];
    if (deps.env.RESTAURANT_EMAIL) messages.push({ to: deps.env.RESTAURANT_EMAIL, replyTo: r.email, ...restaurantNotice(r) });
    // Un e-mail qui échoue n'annule pas la réservation : elle est en base, le gérant la voit.
    const sent = await sendAll(deps, row.id, messages);

    // emailed : le client a-t-il reçu sa confirmation (et donc son lien d'annulation) ?
    return reply(200, { ok: true, id: row.id, emailed: sent[0] === true });
  } catch (err) {
    deps.log('reserve : erreur inattendue', { error: String((err as Error)?.message ?? err) });
    return reply(500, { ok: false, message: MESSAGES.server });
  }
}

export async function handleCancel(req: Request, deps: Deps): Promise<Response> {
  const { reply, early, body } = await prelude(req, deps);
  if (early) return early;

  const token = (body as { token?: unknown } | null)?.token;
  if (typeof token !== 'string' || !UUID_RE.test(token)) return reply(400, { ok: false, message: MESSAGES.badToken });

  try {
    const { data, error } = await deps.db.rpc('cancel_reservation', { p_token: token });
    if (error) return dbFailure(error, reply, deps, 'cancel');
    const row = firstRow<{ id: string; already: boolean }>(data);
    if (!row) throw new Error('cancel_reservation sans résultat');

    if (!row.already) {
      deps.log('réservation annulée', { reservation: row.id });
      // L'annulation est faite : un souci de lecture ou d'e-mail ne doit pas la faire paraître ratée.
      try {
        const info = await deps.db.reservation(row.id);
        if (info) {
          const messages: OutgoingEmail[] = [];
          if (info.email) messages.push({ to: info.email, ...cancellationEmail(info) });
          if (deps.env.RESTAURANT_EMAIL) {
            messages.push({ to: deps.env.RESTAURANT_EMAIL, ...(info.email ? { replyTo: info.email } : {}), ...restaurantCancelNotice(info) });
          }
          await sendAll(deps, row.id, messages);
        }
      } catch (err) {
        deps.log('cancel : e-mails non envoyés', { reservation: row.id, error: String((err as Error)?.message ?? err) });
      }
    }
    return reply(200, { ok: true, already: row.already });
  } catch (err) {
    deps.log('cancel : erreur inattendue', { error: String((err as Error)?.message ?? err) });
    return reply(500, { ok: false, message: 'Un souci technique nous empêche d’annuler. Réessayez dans un instant ou appelez-nous.' });
  }
}
