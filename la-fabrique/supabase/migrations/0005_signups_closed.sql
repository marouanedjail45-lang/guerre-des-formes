-- La Fabrique — inscriptions fermées.
-- Seul le gérant a un compte. Toute création de compte passant par le service Auth de Supabase
-- (inscription publique, invitation, « Add user » du tableau de bord) est refusée ici, même si
-- l'option « Allow new users to sign up » reste cochée. Un nouveau compte gérant se crée en SQL
-- (rôle postgres), voir LANCEMENT.md. Les connexions et « mot de passe oublié » ne sont pas touchés.

create function public.block_signups() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if current_user = 'supabase_auth_admin' then
    raise exception 'Inscriptions fermées.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.block_signups() from public, anon, authenticated;

create trigger block_signups
  before insert on auth.users
  for each row execute function public.block_signups();
