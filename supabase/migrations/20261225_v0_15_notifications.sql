-- v0.15 : notifications push pour un match ou un message. Uniquement des ajouts.
create extension if not exists pg_net;

-- Un téléphone abonné. L'adresse d'envoi n'est visible que par son propriétaire.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Seulement les services de notification connus : la fonction n'appelle jamais une autre adresse.
  endpoint text not null unique check (length(endpoint) < 1000 and endpoint ~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)/'),
  p256dh text not null check (length(p256dh) between 80 and 100),
  auth text not null check (length(auth) between 16 and 40),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy "abonnements : lire les siens" on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy "abonnements : supprimer les siens" on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

-- Clés d'envoi (VAPID), créées par la fonction « push » à son premier appel. Jamais lisibles par l'app.
create table public.push_keys (
  id boolean primary key default true check (id),
  public_key text not null,
  private_jwk jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.push_keys enable row level security;
revoke all on public.push_keys from anon, authenticated;
grant all on public.push_keys to service_role;

-- Une notification à envoyer. Son identifiant ne sert qu'une fois : inutile de protéger l'appel par un autre secret.
create table public.push_events (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('message', 'match', 'test')),
  trip_id uuid references public.trips(id) on delete cascade,
  ref_id uuid,
  actor uuid,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index push_events_created_idx on public.push_events (created_at);
alter table public.push_events enable row level security;
revoke all on public.push_events from anon, authenticated;
grant all on public.push_events to service_role;

-- Enregistre l'événement et prévient la fonction. Ne fait rien si personne n'est abonné.
create function public.queue_push(p_kind text, p_trip uuid, p_ref uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not exists (
    select 1 from public.push_subscriptions s
    where case when p_kind = 'test' then s.user_id = p_actor
      else s.user_id is distinct from p_actor and s.user_id in (
        select m.user_id from public.island_members m join public.trips t on t.island_id = m.island_id where t.id = p_trip) end
  ) then return; end if;
  delete from public.push_events where created_at < now() - interval '7 days';
  insert into public.push_events (kind, trip_id, ref_id, actor) values (p_kind, p_trip, p_ref, p_actor) returning id into v_id;
  perform net.http_post(
    url := 'https://hoegrbocscopeautmsvh.supabase.co/functions/v1/push',
    body := jsonb_build_object('event', v_id),
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 15000);
end $$;
revoke all on function public.queue_push(text, uuid, uuid, uuid) from public, anon, authenticated;

-- Une notification en panne ne doit jamais empêcher un message ou un vote : les erreurs sont seulement notées.
create function public.on_message_push() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.queue_push('message', new.trip_id, new.id, new.user_id);
  return new;
exception when others then
  raise warning 'notification de message : %', sqlerrm;
  return new;
end $$;
revoke all on function public.on_message_push() from public, anon, authenticated;
create trigger messages_push after insert on public.messages for each row execute function public.on_message_push();

-- Un vrai match = deux oui. « Ajouter » sans attendre l'autre marque aussi l'idée, mais ne prévient personne.
create function public.on_match_push() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.swipes where idea_id = new.id and vote = 'yes') >= 2 then
    perform public.queue_push('match', new.trip_id, new.id, auth.uid());
  end if;
  return new;
exception when others then
  raise warning 'notification de match : %', sqlerrm;
  return new;
end $$;
revoke all on function public.on_match_push() from public, anon, authenticated;
create trigger ideas_match_push after update of matched on public.ideas
  for each row when (new.matched and not old.matched) execute function public.on_match_push();

-- Abonne ce téléphone au compte connecté (il change de propriétaire si l'autre compte s'y connecte).
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (auth.uid(), p_endpoint, p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
  -- Dix appareils au plus par personne.
  delete from public.push_subscriptions where user_id = auth.uid() and endpoint <> p_endpoint and id not in (
    select id from public.push_subscriptions where user_id = auth.uid() and endpoint <> p_endpoint order by created_at desc limit 9);
end $$;
revoke all on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- Notification d'essai, sur ses propres appareils, par le même chemin que les vraies.
create function public.test_push() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if exists (select 1 from public.push_events where kind = 'test' and actor = auth.uid() and created_at > now() - interval '15 seconds') then
    raise exception 'trop rapide';
  end if;
  perform public.queue_push('test', null, null, auth.uid());
end $$;
revoke all on function public.test_push() from public, anon;
grant execute on function public.test_push() to authenticated;
