// Branchement Deno des dépendances (Supabase service_role, Resend, console).
// Exclu de tsc (globals Deno, imports npm:) avec les index.ts : voir tsconfig.json.
// @ts-nocheck — fichier Deno uniquement.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { serviceKey } from './env.ts';
import { createRateLimiter } from './rate-limit.ts';
import type { Deps, OutgoingEmail } from './handlers.ts';

// Adresse publique du site (pas un secret) : utilisée si le secret SITE_URL n'est pas défini.
// Avec un nom de domaine, définir SITE_URL dans Supabase (Edge Functions > Secrets).
const DEFAULT_SITE_URL = 'https://lafabrique-saintetienne.com';
// Expéditeur (domaine vérifié dans Resend) et boîte du restaurant : publics, surchargeables par secret.
const DEFAULT_MAIL_FROM = 'La Fabrique <reservations@mail.lafabrique-saintetienne.com>';
const DEFAULT_RESTAURANT_EMAIL = 'lafabriquedu42000@gmail.com';

const env = (k: string): string | undefined => Deno.env.get(k) ?? undefined;
const required = (k: string): string => {
  const v = env(k);
  if (!v) throw new Error(`Variable d’environnement manquante : ${k}`);
  return v;
};

export function makeDeps(limit: number): Deps {
  const supabase = createClient(required('SUPABASE_URL'), serviceKey(env), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const resendKey = env('RESEND_API_KEY');
  const from = env('MAIL_FROM') ?? DEFAULT_MAIL_FROM;

  return {
    db: {
      rpc: (fn, args) => supabase.rpc(fn, args),
      async reservation(id) {
        const { data, error } = await supabase
          .from('reservations')
          .select('day, slot, party, name, email, phone, note')
          .eq('id', id)
          .maybeSingle();
        if (error) throw new Error(`lecture réservation : ${error.code}`);
        return data;
      },
    },
    async sendEmail(m: OutgoingEmail) {
      if (!resendKey || !from) throw new Error('RESEND_API_KEY ou MAIL_FROM absent');
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${resendKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          from,
          to: [m.to],
          subject: m.subject,
          html: m.html,
          text: m.text,
          ...(m.replyTo ? { reply_to: m.replyTo } : {}),
        }),
      });
      if (!res.ok) throw new Error(`Resend HTTP ${res.status}`);
    },
    env: { SITE_URL: env('SITE_URL') ?? DEFAULT_SITE_URL, RESTAURANT_EMAIL: env('RESTAURANT_EMAIL') ?? DEFAULT_RESTAURANT_EMAIL },
    limiter: createRateLimiter(limit, 60 * 60 * 1000),
    log: (message, extra) => console.log(JSON.stringify({ message, ...extra })),
  };
}
