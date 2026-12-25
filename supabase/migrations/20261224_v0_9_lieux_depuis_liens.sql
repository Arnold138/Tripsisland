-- v0.9 : lieux ajoutés depuis un lien ou une capture. Uniquement des ajouts.
alter table public.activities add column if not exists city text;
alter table public.activities add column if not exists source_url text;

-- Une analyse (lien, texte ou capture) et les lieux trouvés, en attente de validation.
create table public.captures (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  source_url text,
  input_hash text not null,
  status text not null default 'analyzing' check (status in ('waiting','analyzing','pending','failed','done')),
  summary text,
  places jsonb not null default '[]'::jsonb,
  analyzed_at timestamptz,
  created_at timestamptz not null default now()
);
create index captures_trip_idx on public.captures (trip_id, input_hash);
alter table public.captures enable row level security;
create policy "captures : lire si membre" on public.captures for select to authenticated using (is_trip_member(trip_id));
create policy "captures : valider si membre" on public.captures for update to authenticated using (is_trip_member(trip_id)) with check (is_trip_member(trip_id));
-- Création réservée à la fonction serveur : la limite par jour ne peut pas être contournée.
revoke all on public.captures from anon, authenticated;
grant select on public.captures to authenticated;
grant update (status, places) on public.captures to authenticated;
grant all on public.captures to service_role;
alter publication supabase_realtime add table public.captures;

-- Clé personnelle du raccourci iPhone : seule son empreinte est gardée.
create table public.share_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  key_hash text not null unique,
  created_at timestamptz not null default now()
);
alter table public.share_keys enable row level security;
revoke all on public.share_keys from anon, authenticated;
grant all on public.share_keys to service_role;

create function public.create_share_key() returns text
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  k := 'trip_' || encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.share_keys (user_id, key_hash)
    values (auth.uid(), encode(extensions.digest(k, 'sha256'), 'hex'))
    on conflict (user_id) do update set key_hash = excluded.key_hash, created_at = now();
  return k;
end $$;
revoke all on function public.create_share_key() from public, anon;
grant execute on function public.create_share_key() to authenticated;
