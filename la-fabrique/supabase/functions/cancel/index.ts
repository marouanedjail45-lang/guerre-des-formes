// Fonction Supabase `cancel` (Deno) : annulation par le lien reçu par e-mail.
import { handleCancel } from '../_shared/handlers.ts';
import { makeDeps } from '../_shared/deno.ts';

// 10 essais par heure et par IP : un jeton est un UUID aléatoire, impossible à deviner.
const deps = makeDeps(10);

Deno.serve((req) => handleCancel(req, deps));
