// Fonction Supabase `reserve` (Deno) : réservation en ligne. Toute la logique est dans
// _shared/handlers.ts (testée avec vitest) ; ici, seulement le branchement.
import { handleReserve } from '../_shared/handlers.ts';
import { makeDeps } from '../_shared/deno.ts';

// 5 demandes par heure et par IP (mémoire de l'instance).
const deps = makeDeps(5);

Deno.serve((req) => handleReserve(req, deps));
