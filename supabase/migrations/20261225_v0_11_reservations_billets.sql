-- v0.11 : « À réserver » et billets. Uniquement des ajouts, ignorés par les versions précédentes.
-- booking vide = l'app déduit l'état des notes (« Réservé sur… », « À réserver »).
alter table public.activities add column if not exists booking text check (booking in ('none', 'todo', 'booked'));
alter table public.activities add column if not exists booking_opens_at timestamptz;
alter table public.activities add column if not exists booking_url text;

-- Billets, QR codes et confirmations d'une activité. Le fichier est dans le stockage privé « tickets ».
create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  path text not null unique,
  name text not null,
  mime text not null,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint tickets_path_du_voyage check (split_part(path, '/', 1) = trip_id::text)
);
create index tickets_trip_idx on public.tickets (trip_id);
create index tickets_activity_idx on public.tickets (activity_id);
alter table public.tickets enable row level security;
revoke all on public.tickets from anon, authenticated;
grant select, insert, delete on public.tickets to authenticated;
grant all on public.tickets to service_role;
create policy "billets : lire si membre" on public.tickets for select to authenticated using (is_trip_member(trip_id));
create policy "billets : ajouter si membre" on public.tickets for insert to authenticated with check (
  is_trip_member(trip_id)
  and created_by = (select auth.uid())
  and exists (select 1 from public.activities a where a.id = activity_id and a.trip_id = tickets.trip_id)
);
create policy "billets : supprimer si membre" on public.tickets for delete to authenticated using (is_trip_member(trip_id));
alter publication supabase_realtime add table public.tickets;

-- Stockage privé : 10 Mo par fichier, images et PDF, rangés par voyage (<voyage>/<fichier>).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('tickets', 'tickets', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
create policy "billets stockage : lire" on storage.objects for select to authenticated
  using (bucket_id = 'tickets' and is_trip_member(((storage.foldername(name))[1])::uuid));
create policy "billets stockage : ajouter" on storage.objects for insert to authenticated
  with check (bucket_id = 'tickets' and is_trip_member(((storage.foldername(name))[1])::uuid));
create policy "billets stockage : supprimer" on storage.objects for delete to authenticated
  using (bucket_id = 'tickets' and is_trip_member(((storage.foldername(name))[1])::uuid));
