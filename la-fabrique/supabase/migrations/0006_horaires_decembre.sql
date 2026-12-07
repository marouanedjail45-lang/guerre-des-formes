-- Nouveaux horaires (décembre 2026), brunch retiré jusqu'à janvier.
-- Réservable (le soir) : mar–jeu 19:00–22:30 ; ven–sam 19:00–23:00 ; dim 18:00–22:30.
-- Le coffee shop (mar–sam 16:00–19:00) reste sans réservation. Lundi fermé.
-- Le service 'brunch' reste accepté par le schéma mais n'a plus aucun créneau.
-- Doit rester aligné avec src/lib/schedule.ts (vérifié par tests/db.test.ts).
create or replace function public.service_slots(p_day date, p_service text) returns setof time
  language sql immutable
  set search_path = public
as $$
  with w(open_t, close_t) as (
    select * from (values
      -- isodow : 1 = lundi … 7 = dimanche
      (case when p_service <> 'soir' then null
            when extract(isodow from p_day) = 7 then time '18:00'
            when extract(isodow from p_day) between 2 and 6 then time '19:00' end,
       case when extract(isodow from p_day) in (5, 6) then time '23:00' else time '22:30' end)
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
