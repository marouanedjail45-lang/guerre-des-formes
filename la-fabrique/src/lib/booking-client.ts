// Appels de réservation depuis le navigateur. Volontairement sans supabase-js (simple fetch) :
// la section réservation ne charge que quelques Ko. Même configuration que getSupabase()
// (supabaseConfig) : sans elle, bookingClient() renvoie null et le formulaire n'est pas affiché.
import { hhmm } from '../../supabase/functions/_shared/format.ts';
import type { ReserveInput } from '../../supabase/functions/_shared/validation.ts';
import { supabaseConfig } from './supabase';

export type { ReserveInput };

export interface Slot {
  service: 'brunch' | 'soir';
  slot: string; // 'HH:MM'
  remaining: number;
}
export type Failure = { ok: false; status?: number; message: string };
export type ReserveResult = { ok: true; id: string } | Failure;
export type CancelResult = { ok: true; already: boolean } | Failure;

export const NETWORK_ERROR = 'Pas de connexion : vérifiez votre réseau puis réessayez.';
export const SERVER_ERROR = 'Un souci technique nous empêche d’enregistrer votre demande. Réessayez dans un instant ou appelez-nous.';

interface Config {
  url: string;
  anonKey: string;
  fetch?: typeof fetch;
}

export function createBookingClient(cfg: Config) {
  const doFetch = cfg.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const headers = {
    'content-type': 'application/json',
    apikey: cfg.anonKey,
    authorization: `Bearer ${cfg.anonKey}`,
  };
  const post = (path: string, body: unknown) => doFetch(`${cfg.url}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });

  /** Appel à une fonction (reserve / cancel) : toute réponse est ramenée à { ok, … } ou { ok:false, message }. */
  async function callFunction<T extends { ok: true }>(name: string, body: unknown): Promise<T | Failure> {
    let res: Response;
    try {
      res = await post(`/functions/v1/${name}`, body);
    } catch {
      return { ok: false, message: NETWORK_ERROR };
    }
    let json: { ok?: boolean; message?: string } | null = null;
    try {
      json = await res.json();
    } catch {
      /* réponse illisible (passerelle, HTML…) */
    }
    if (res.ok && json?.ok) return json as T;
    return { ok: false, status: res.status, message: json?.message || SERVER_ERROR };
  }

  return {
    async getAvailability(day: string, party: number): Promise<Slot[]> {
      const res = await post('/rest/v1/rpc/get_availability', { p_day: day, p_party: party });
      if (!res.ok) throw new Error(`get_availability : HTTP ${res.status}`);
      const rows = (await res.json()) as Slot[];
      return rows.map((r) => ({ service: r.service, slot: hhmm(r.slot), remaining: r.remaining }));
    },
    /** Taille max de groupe réglée par le gérant (get_public_settings), ou null si indisponible. */
    async getMaxParty(): Promise<number | null> {
      try {
        const res = await post('/rest/v1/rpc/get_public_settings', {});
        if (!res.ok) return null;
        const rows = (await res.json()) as { max_party?: unknown }[];
        const n = rows?.[0]?.max_party;
        return typeof n === 'number' && Number.isInteger(n) && n >= 1 ? n : null;
      } catch {
        return null;
      }
    },
    async reserve(input: ReserveInput): Promise<ReserveResult> {
      const r = await callFunction<{ ok: true; id?: string }>('reserve', input);
      return r.ok ? { ok: true, id: r.id ?? '' } : r;
    },
    async cancel(token: string): Promise<CancelResult> {
      const r = await callFunction<{ ok: true; already?: boolean }>('cancel', { token });
      return r.ok ? { ok: true, already: !!r.already } : r;
    },
  };
}

export type BookingClient = ReturnType<typeof createBookingClient>;

/** Client configuré depuis l'environnement public, ou null si la réservation en ligne n'est pas branchée. */
export function bookingClient(): BookingClient | null {
  const cfg = supabaseConfig();
  return cfg ? createBookingClient(cfg) : null;
}
