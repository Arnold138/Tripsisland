-- v0.12 : dépenses à deux, en yens. Uniquement des ajouts.
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  kind text not null default 'expense' check (kind in ('expense','refund')),
  title text not null check (char_length(title) between 1 and 120),
  amount integer not null check (amount between 1 and 100000000), -- yens, sans décimales
  paid_by uuid not null references auth.users(id) on delete cascade,
  -- Vide : partagé moitié-moitié. Sinon : la dépense est entièrement pour cette personne.
  for_user uuid references auth.users(id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  -- Un remboursement va toujours de l'un vers l'autre.
  constraint expenses_refund_target check (kind <> 'refund' or (for_user is not null and for_user <> paid_by))
);
create index expenses_trip_idx on public.expenses (trip_id, day);
alter table public.expenses enable row level security;
create policy "dépenses : membres" on public.expenses for all to authenticated
  using (is_trip_member(trip_id))
  with check (
    is_trip_member(trip_id)
    -- Le payeur et le bénéficiaire sont forcément des membres de ce voyage.
    and exists (select 1 from public.trips t join public.island_members m on m.island_id = t.island_id
                where t.id = expenses.trip_id and m.user_id = expenses.paid_by)
    and (for_user is null or exists (select 1 from public.trips t join public.island_members m on m.island_id = t.island_id
                where t.id = expenses.trip_id and m.user_id = expenses.for_user))
  );
revoke all on public.expenses from anon, authenticated;
grant select, insert, update, delete on public.expenses to authenticated;
grant all on public.expenses to service_role;
alter publication supabase_realtime add table public.expenses;
