-- La Fabrique — mise en production.
-- 1. Conservation RGPD : les réservations sont supprimées 12 mois après la visite
--    (promesse de la page Confidentialité), chaque nuit via pg_cron.
-- 2. Droits explicites sur les tables : on ne dépend plus des privilèges par défaut de
--    Supabase. La RLS (0001, 0003) filtre ensuite les lignes.

-- ---------- 1. Purge ----------
create function public.purge_old_reservations() returns int
  language plpgsql volatile security definer
  set search_path = public
as $$
declare
  v_count int;
begin
  delete from reservations where day < (now_paris())::date - interval '12 months';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.purge_old_reservations() from public, anon, authenticated;

-- Planification quotidienne (3h17, heure du serveur = UTC). pg_cron existe sur Supabase ;
-- ailleurs (tests PGlite, Postgres sans l'extension) la migration passe sans planifier.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension if not exists pg_cron;
      perform cron.schedule('purge-resa', '17 3 * * *', 'select public.purge_old_reservations()');
    exception when others then
      raise notice 'pg_cron indisponible (%), purge non planifiée', sqlerrm;
    end;
  end if;
end
$$;

-- ---------- 2. Droits ----------
-- Lecture publique : carte, réglages ; fermetures sans leur motif (privé, pour le gérant).
grant select on public.menu_items, public.settings to anon, authenticated;
revoke select on public.closures from anon;
grant select (id, day, service) on public.closures to anon;
grant select on public.closures to authenticated;

-- Gérant (filtré par is_admin() dans les politiques de 0003).
grant select, insert, update on public.reservations to authenticated;
grant select, insert, update, delete on public.menu_items, public.closures to authenticated;
grant update on public.settings to authenticated;
grant usage on all sequences in schema public to authenticated;

-- Fonctions edge (clé service_role, RLS contournée) : lecture d'une réservation pour l'e-mail
-- d'annulation, et le reste au besoin.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage on all sequences in schema public to service_role;
