-- v0.22 : notifications pour le carnet, les dépenses, le compte à rebours et l'arrivée dans une ville. Uniquement des ajouts.
-- Règle d'Arnold : pas de harcèlement. D'où les plafonds ci-dessous.
alter table public.push_prefs
  add column stamps boolean not null default true,
  add column expenses boolean not null default true,
  add column journey boolean not null default true;

alter table public.push_events drop constraint push_events_kind_check;
alter table public.push_events add constraint push_events_kind_check
  check (kind in ('message', 'match', 'test', 'reminder', 'stamp', 'expense', 'countdown', 'arrival'));

-- Tampons et dépenses : un seul de chaque toutes les quatre heures par voyage et par auteur.
create function public.push_recent(p_kind text, p_trip uuid, p_actor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.push_events e where e.kind = p_kind and e.trip_id = p_trip and e.actor = p_actor and e.created_at > now() - interval '4 hours');
$$;
revoke all on function public.push_recent(text, uuid, uuid) from public, anon, authenticated;

create or replace function public.push_targets(p_kind text, p_trip uuid, p_actor uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct s.user_id from public.push_subscriptions s
  left join public.push_prefs p on p.user_id = s.user_id
  where case when p_kind = 'test' then s.user_id = p_actor
    else s.user_id is distinct from p_actor
      and s.user_id in (select m.user_id from public.island_members m join public.trips t on t.island_id = m.island_id where t.id = p_trip)
      and case p_kind when 'message' then coalesce(p.messages, true) when 'match' then coalesce(p.matches, true)
        when 'reminder' then coalesce(p.reminders, true) when 'stamp' then coalesce(p.stamps, true)
        when 'expense' then coalesce(p.expenses, true) when 'countdown' then coalesce(p.journey, true)
        when 'arrival' then coalesce(p.journey, true) else false end
    end;
$$;

-- « C'est fait » : un tampon de plus. Une seule fois par activité, même si on coche et décoche. Rien pour un ancien voyage.
create function public.on_stamp_push() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null
    and exists (select 1 from public.trips t where t.id = new.trip_id and t.status = 'upcoming')
    and not public.push_recent('stamp', new.trip_id, auth.uid())
    and not exists (select 1 from public.push_events e where e.kind = 'stamp' and e.ref_id = new.id) then
    perform public.queue_push('stamp', new.trip_id, new.id, auth.uid());
  end if;
  return new;
exception when others then
  raise warning 'notification de tampon : %', sqlerrm;
  return new;
end $$;
revoke all on function public.on_stamp_push() from public, anon, authenticated;
create trigger activities_stamp_push after update of done on public.activities
  for each row when (new.done and not old.done) execute function public.on_stamp_push();

-- Dépense ou remboursement ajouté. Ce qu'on paie pour soi seul ne regarde pas l'autre.
create function public.on_expense_push() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and new.for_user is distinct from new.paid_by
    and exists (select 1 from public.trips t where t.id = new.trip_id and t.status = 'upcoming')
    and not public.push_recent('expense', new.trip_id, auth.uid()) then
    perform public.queue_push('expense', new.trip_id, new.id, auth.uid());
  end if;
  return new;
exception when others then
  raise warning 'notification de dépense : %', sqlerrm;
  return new;
end $$;
revoke all on function public.on_expense_push() from public, anon, authenticated;
create trigger expenses_push after insert on public.expenses for each row execute function public.on_expense_push();

-- Toutes les heures. Compte à rebours à 9 h, trois fois en tout ; arrivée dans une ville à 19 h, heure du pays.
-- Pour « arrival », la fonction « push » vérifie qu'on vient bien d'arriver pour au moins deux jours, sinon rien ne part.
create function public.queue_journey() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    select x.id, case when x.today < x.start_date then 'countdown' else 'arrival' end as kind
    from (
      select t.id, t.start_date, t.end_date, l.at::date as today, extract(hour from l.at) as h
      from public.trips t cross join lateral (
        select case when (now() at time zone 'Europe/Paris')::date >= t.start_date and t.lon is not null
          then (now() at time zone 'UTC') + round(t.lon / 15) * interval '1 hour' else now() at time zone 'Europe/Paris' end as at) l
      where t.status = 'upcoming' and t.start_date is not null and t.end_date is not null
    ) x
    where (x.h = 9 and x.start_date - x.today in (30, 7, 1))
       or (x.h = 19 and x.today >= x.start_date and x.today < x.end_date)
  loop
    begin
      if not exists (select 1 from public.push_events e where e.trip_id = r.id and e.kind = r.kind and e.created_at > now() - interval '12 hours') then
        perform public.queue_push(r.kind, r.id, null, null);
      end if;
    exception when others then raise warning 'voyage : %', sqlerrm; -- un voyage en panne ne bloque pas les autres
    end;
  end loop;
end $$;
revoke all on function public.queue_journey() from public, anon, authenticated;
select cron.schedule('arrivees-voyage', '10 * * * *', 'select public.queue_journey()');
