-- v0.15 (suite) : choix des notifications et rappels sur ce qui manque au voyage. Uniquement des ajouts.
create extension if not exists pg_cron;

-- Ce que chacun veut recevoir. Pas de ligne = tout est activé.
create table public.push_prefs (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  messages boolean not null default true,
  matches boolean not null default true,
  reminders boolean not null default true
);
alter table public.push_prefs enable row level security;
create policy "choix : lire les siens" on public.push_prefs for select to authenticated using (user_id = (select auth.uid()));
create policy "choix : créer les siens" on public.push_prefs for insert to authenticated with check (user_id = (select auth.uid()));
create policy "choix : modifier les siens" on public.push_prefs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.push_prefs from anon, authenticated;
grant select, insert, update on public.push_prefs to authenticated;
grant all on public.push_prefs to service_role;

-- for_day : jour local du voyage au moment du rappel. delivered : un rappel est vraiment parti (pour les espacer).
alter table public.push_events add column for_day date, add column delivered boolean not null default false;
alter table public.push_events drop constraint push_events_kind_check;
alter table public.push_events add constraint push_events_kind_check check (kind in ('message', 'match', 'test', 'reminder'));

-- Qui prévenir : les membres du voyage sauf l'auteur, abonnés, et qui veulent ce type de notification.
create function public.push_targets(p_kind text, p_trip uuid, p_actor uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct s.user_id from public.push_subscriptions s
  left join public.push_prefs p on p.user_id = s.user_id
  where case when p_kind = 'test' then s.user_id = p_actor
    else s.user_id is distinct from p_actor
      and s.user_id in (select m.user_id from public.island_members m join public.trips t on t.island_id = m.island_id where t.id = p_trip)
      and case p_kind when 'message' then coalesce(p.messages, true) when 'match' then coalesce(p.matches, true)
        when 'reminder' then coalesce(p.reminders, true) else false end
    end;
$$;
revoke all on function public.push_targets(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.push_targets(text, uuid, uuid) to service_role;

create or replace function public.queue_push(p_kind text, p_trip uuid, p_ref uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_day date;
begin
  if not exists (select 1 from public.push_targets(p_kind, p_trip, p_actor)) then return; end if;
  -- Avant le départ : heure de Paris. Pendant le voyage : heure du pays, estimée par sa longitude.
  select case when (now() at time zone 'Europe/Paris')::date between t.start_date and t.end_date and t.lon is not null
      then ((now() at time zone 'UTC') + round(t.lon / 15) * interval '1 hour')::date end
    into v_day from public.trips t where t.id = p_trip;
  delete from public.push_events where created_at < now() - interval '30 days';
  insert into public.push_events (kind, trip_id, ref_id, actor, for_day)
    values (p_kind, p_trip, p_ref, p_actor, coalesce(v_day, (now() at time zone 'Europe/Paris')::date)) returning id into v_id;
  perform net.http_post(
    url := 'https://hoegrbocscopeautmsvh.supabase.co/functions/v1/push',
    body := jsonb_build_object('event', v_id),
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 15000);
end $$;

-- Toutes les heures : les voyages où il est 18 h. La fonction « push » décide s'il y a quelque chose à rappeler.
create function public.queue_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    select t.id from public.trips t
    where t.status = 'upcoming' and t.start_date is not null and t.end_date >= (now() at time zone 'Europe/Paris')::date
      and extract(hour from case when (now() at time zone 'Europe/Paris')::date >= t.start_date and t.lon is not null
        then (now() at time zone 'UTC') + round(t.lon / 15) * interval '1 hour' else now() at time zone 'Europe/Paris' end) = 18
      and not exists (select 1 from public.push_events e where e.trip_id = t.id and e.kind = 'reminder' and e.created_at > now() - interval '12 hours')
  loop
    begin
      perform public.queue_push('reminder', r.id, null, null);
    exception when others then raise warning 'rappel : %', sqlerrm; -- un voyage en panne ne bloque pas les autres
    end;
  end loop;
  delete from cron.job_run_details where end_time < now() - interval '7 days';
end $$;
revoke all on function public.queue_reminders() from public, anon, authenticated;
select cron.schedule('rappels-voyage', '5 * * * *', 'select public.queue_reminders()');
