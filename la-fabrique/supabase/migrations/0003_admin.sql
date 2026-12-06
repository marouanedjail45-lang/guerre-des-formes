-- La Fabrique — espace gérant.
-- Un gérant = un compte Supabase Auth dont l'id figure dans `admins` (ajouté à la main
-- depuis le tableau de bord Supabase). Les politiques ci-dessous s'ajoutent aux lectures
-- publiques de 0001 (les politiques RLS se combinent par OU).

create function public.is_admin() returns boolean
  language sql stable security definer
  set search_path = public
as $$
  select exists (select 1 from admins where user_id = auth.uid())
$$;

-- Réservations : lecture, ajout, modification (statut). Pas de suppression : on garde l'historique.
create policy reservations_admin_select on public.reservations
  for select to authenticated using (is_admin());
create policy reservations_admin_insert on public.reservations
  for insert to authenticated with check (is_admin());
create policy reservations_admin_update on public.reservations
  for update to authenticated using (is_admin()) with check (is_admin());

-- Fermetures et carte : tous droits.
create policy closures_admin_all on public.closures
  for all to authenticated using (is_admin()) with check (is_admin());
create policy menu_items_admin_all on public.menu_items
  for all to authenticated using (is_admin()) with check (is_admin());

-- Réglages : modification seulement (la ligne id = 1 existe toujours).
create policy settings_admin_update on public.settings
  for update to authenticated using (is_admin()) with check (is_admin());

-- E-mail obligatoire pour les réservations en ligne seulement : une réservation prise
-- au téléphone peut ne pas en avoir (enregistré comme chaîne vide). Le reste est inchangé.
create or replace function public.create_reservation(
  p_day date,
  p_slot time,
  p_party int,
  p_name text,
  p_email text,
  p_phone text,
  p_note text,
  p_source text default 'web',
  p_check_window boolean default true
) returns table (id uuid, cancel_token uuid)
  language plpgsql volatile security definer
  set search_path = public
as $$
declare
  v_settings settings;
  v_service text;
  v_window text;
begin
  -- Sérialise les réservations d'une même journée.
  perform pg_advisory_xact_lock(hashtext(p_day::text));

  select * into v_settings from settings where settings.id = 1;

  if p_party is null or p_party < 1 then
    raise exception 'Nombre de personnes invalide.' using errcode = 'P0001';
  end if;
  if p_party > v_settings.max_party then
    raise exception 'Au-delà de % personnes, appelez-nous.', v_settings.max_party using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_name), '') = '' then
    raise exception 'Merci d’indiquer votre nom.' using errcode = 'P0001';
  end if;
  if coalesce(p_source, 'web') = 'web' and coalesce(btrim(p_email), '') = '' then
    raise exception 'Merci d’indiquer votre e-mail.' using errcode = 'P0001';
  end if;
  if p_day is null or p_slot is null or extract(isodow from p_day) = 1 then
    raise exception 'Nous sommes fermés ce jour-là.' using errcode = 'P0001';
  end if;

  v_service := slot_service(p_day, p_slot);
  if v_service is null then
    raise exception 'Créneau indisponible.' using errcode = 'P0001';
  end if;
  if is_closed(p_day, v_service) then
    raise exception 'Nous sommes fermés ce jour-là.' using errcode = 'P0001';
  end if;

  if p_check_window then
    v_window := within_window(p_day, p_slot);
    if v_window is not null then
      raise exception '%', v_window using errcode = 'P0001';
    end if;
  end if;

  if peak_occupancy(p_day, p_slot, service_duration(v_service)) + p_party > v_settings.online_capacity then
    raise exception 'Plus assez de places à cette heure.' using errcode = 'P0001';
  end if;

  return query
    insert into reservations as r (day, slot, service, party, name, email, phone, note, source)
    values (p_day, p_slot, v_service, p_party, btrim(p_name), coalesce(btrim(p_email), ''),
            nullif(btrim(p_phone), ''), nullif(btrim(p_note), ''), coalesce(p_source, 'web'))
    returning r.id, r.cancel_token;
end;
$$;

-- Réservation prise au téléphone par le gérant : mêmes règles (horaires, fermetures, capacité),
-- sans la fenêtre 2 h / 60 jours, e-mail facultatif.
create function public.admin_add_reservation(
  p_day date,
  p_slot time,
  p_party int,
  p_name text,
  p_email text,
  p_phone text,
  p_note text
) returns uuid
  language plpgsql volatile security definer
  set search_path = public
as $$
declare
  v_max int;
  v_id uuid;
begin
  if not is_admin() then
    raise exception 'Accès réservé au gérant.' using errcode = 'P0001';
  end if;
  select max_party into v_max from settings where id = 1;
  if p_party > v_max then
    raise exception 'Groupe de plus de % personnes : augmentez la taille max dans Réglages.', v_max using errcode = 'P0001';
  end if;
  select r.id into v_id
  from create_reservation(p_day, p_slot, p_party, p_name, p_email, p_phone, p_note, 'telephone', false) as r;
  return v_id;
end;
$$;

-- Réglages publics utiles au formulaire de réservation.
create function public.get_public_settings() returns table (max_party int)
  language sql stable security definer
  set search_path = public
as $$
  select s.max_party from settings s where s.id = 1
$$;

revoke execute on function
  public.is_admin(),
  public.admin_add_reservation(date, time, int, text, text, text, text),
  public.get_public_settings()
from public, anon, authenticated;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_add_reservation(date, time, int, text, text, text, text) to authenticated;
grant execute on function public.get_public_settings() to anon, authenticated, service_role;
