-- La Fabrique — règles de réservation.
-- Horaires (Europe/Paris) : lundi fermé ; mar–ven soir 19:00–22:30 ;
-- sam–dim brunch 11:00–15:00, soir 17:00–23:00. Créneaux toutes les 30 min,
-- dernier créneau = fermeture − 60 min. Occupation : brunch 90 min, soir 120 min.
-- Doit rester aligné avec src/lib/schedule.ts (vérifié par tests/db.test.ts).

-- Heure locale de Paris ; surchargeable en test via le GUC test.now ('YYYY-MM-DD HH:MI').
create function public.now_paris() returns timestamp
  language sql stable
  set search_path = public
as $$
  select coalesce(
    nullif(current_setting('test.now', true), '')::timestamp,
    (now() at time zone 'Europe/Paris')
  )
$$;

create function public.service_slots(p_day date, p_service text) returns setof time
  language sql immutable
  set search_path = public
as $$
  with w(open_t, close_t) as (
    select * from (values
      -- isodow : 1 = lundi … 7 = dimanche
      (case when extract(isodow from p_day) in (6, 7) and p_service = 'brunch' then time '11:00' end,
       time '15:00'),
      (case when extract(isodow from p_day) in (6, 7) and p_service = 'soir' then time '17:00'
            when extract(isodow from p_day) between 2 and 5 and p_service = 'soir' then time '19:00' end,
       case when extract(isodow from p_day) in (6, 7) then time '23:00' else time '22:30' end)
    ) v(o, c)
    where o is not null
  )
  select s::time
  from w, generate_series(
    p_day + open_t,
    p_day + close_t - interval '60 minutes',
    interval '30 minutes'
  ) as s
$$;

create function public.service_duration(p_service text) returns int
  language sql immutable
  set search_path = public
as $$
  select case p_service when 'brunch' then 90 when 'soir' then 120 end
$$;

-- Service auquel appartient un créneau (null si aucun).
create function public.slot_service(p_day date, p_slot time) returns text
  language sql immutable
  set search_path = public
as $$
  select svc from unnest(array['brunch', 'soir']) as svc
  where p_slot in (select public.service_slots(p_day, svc))
  limit 1
$$;

create function public.is_closed(p_day date, p_service text) returns boolean
  language sql stable security definer
  set search_path = public
as $$
  select extract(isodow from p_day) = 1
      or exists (
        select 1 from closures c
        where c.day = p_day and (c.service is null or c.service = p_service)
      )
$$;

-- Occupation maximale sur [p_slot, p_slot + p_dur) : points de contrôle = p_slot et
-- chaque début de réservation existante dans l'intervalle ; à chaque point on somme
-- les tables (confirmed / arrived) dont l'occupation contient ce point.
create function public.peak_occupancy(p_day date, p_slot time, p_dur int) returns int
  language sql stable security definer
  set search_path = public
as $$
  with r as (
    select (extract(epoch from slot) / 60)::int as s,
           (extract(epoch from slot) / 60)::int + service_duration(service) as e,
           party
    from reservations
    where day = p_day and status in ('confirmed', 'arrived')
  ),
  c as (select (extract(epoch from p_slot) / 60)::int as s0),
  pts as (
    select s0 as p from c
    union
    select r.s from r, c where r.s > c.s0 and r.s < c.s0 + p_dur
  )
  select coalesce(max((select coalesce(sum(r.party), 0) from r where r.s <= pts.p and pts.p < r.e)), 0)::int
  from pts
$$;

create function public.within_window(p_day date, p_slot time) returns text
  language sql stable
  set search_path = public
as $$
  select case
    when p_day + p_slot < now_paris() + interval '2 hours'
      then 'Réservation possible jusqu’à 2h avant.'
    when p_day > now_paris()::date + 60
      then 'Réservation possible jusqu’à 60 jours à l’avance.'
  end
$$;

create function public.get_availability(p_day date, p_party int)
  returns table (service text, slot time, remaining int)
  language sql stable security definer
  set search_path = public
as $$
  with st as (select online_capacity, max_party from settings where id = 1),
  cand as (
    select svc, s
    from unnest(array['brunch', 'soir']) as svc,
         lateral service_slots(p_day, svc) as s
    where not is_closed(p_day, svc)
      and within_window(p_day, s) is null
  )
  select cand.svc, cand.s, (st.online_capacity - peak_occupancy(p_day, cand.s, service_duration(cand.svc)))::int
  from cand, st
  where p_party between 1 and st.max_party
    and st.online_capacity - peak_occupancy(p_day, cand.s, service_duration(cand.svc)) >= p_party
  order by cand.s
$$;

create function public.create_reservation(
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
  if coalesce(btrim(p_email), '') = '' then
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
    values (p_day, p_slot, v_service, p_party, btrim(p_name), btrim(p_email),
            nullif(btrim(p_phone), ''), nullif(btrim(p_note), ''), coalesce(p_source, 'web'))
    returning r.id, r.cancel_token;
end;
$$;

create function public.cancel_reservation(p_token uuid)
  returns table (id uuid, day date, slot time, already boolean)
  language plpgsql volatile security definer
  set search_path = public
as $$
declare
  v reservations;
begin
  select * into v from reservations r where r.cancel_token = p_token for update;
  if not found then
    raise exception 'Lien d’annulation invalide.' using errcode = 'P0001';
  end if;

  if v.status <> 'confirmed' then
    return query select v.id, v.day, v.slot, true;
    return;
  end if;

  update reservations r set status = 'cancelled' where r.id = v.id;
  return query select v.id, v.day, v.slot, false;
end;
$$;

-- Droits : Supabase accorde par défaut EXECUTE à public/anon/authenticated ; on referme.
revoke execute on function
  public.now_paris(),
  public.service_slots(date, text),
  public.service_duration(text),
  public.slot_service(date, time),
  public.is_closed(date, text),
  public.peak_occupancy(date, time, int),
  public.within_window(date, time),
  public.get_availability(date, int),
  public.create_reservation(date, time, int, text, text, text, text, text, boolean),
  public.cancel_reservation(uuid)
from public, anon, authenticated;

grant execute on function public.service_slots(date, text) to anon, authenticated, service_role;
grant execute on function public.get_availability(date, int) to anon, authenticated, service_role;
grant execute on function
  public.create_reservation(date, time, int, text, text, text, text, text, boolean),
  public.cancel_reservation(uuid)
to service_role;
