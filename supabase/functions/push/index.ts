// Notifications push. Deux appels :
//  - GET : la clé publique d'envoi, à donner au téléphone pour s'abonner (créée au premier appel) ;
//  - POST { event } : appel de la base (migration v0.15) après un message, un match, un tampon, une dépense, ou à heure fixe.
// Déployée sans contrôle JWT : l'identifiant d'un événement est imprévisible, ne sert qu'une fois,
// et la réponse ne révèle rien. Le destinataire et le texte viennent toujours de la base.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { newVapidKeys, sendPush, type VapidKeys } from './webpush.ts';
import { everyDays, findMissing, type Act, type Plan } from './missing.ts';
import { arrival } from './journey.ts';
import { arrivalNotice, countdownNotice, expenseNotice, matchNotice, messageNotice, reminderNotice, stampNotice, testNotice, type Notice } from './text.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

async function vapidKeys(): Promise<VapidKeys> {
  const read = async () => {
    const { data, error } = await db.from('push_keys').select('public_key, private_jwk').maybeSingle();
    if (error) throw new Error(error.message);
    return data ? { publicKey: data.public_key as string, privateJwk: data.private_jwk as JsonWebKey } : null;
  };
  const known = await read();
  if (known) return known;
  const k = await newVapidKeys();
  // Deux premiers appels simultanés : la première clé enregistrée gagne, d'où la relecture.
  await db.from('push_keys').upsert({ id: true, public_key: k.publicKey, private_jwk: k.privateJwk }, { onConflict: 'id', ignoreDuplicates: true });
  const saved = await read();
  if (!saved) throw new Error('clé non enregistrée');
  return saved;
}

type Event = { id: string; kind: string; trip_id: string | null; ref_id: string | null; actor: string | null; for_day: string | null };

/** Ce qui manque au voyage, ou null si rien ne manque ou si le dernier rappel est trop récent. */
async function reminder(tripId: string, day: string, spaced: boolean): Promise<Notice | null> {
  const [t, a, p] = await Promise.all([
    db.from('trips').select('id, title, start_date, end_date').eq('id', tripId).maybeSingle(),
    db.from('activities').select('*').eq('trip_id', tripId), // « * » : les champs de réservation (v0.11) peuvent manquer
    db.from('day_plans').select('day, city').eq('trip_id', tripId)
  ]);
  // Lecture incomplète : mieux vaut se taire que d'annoncer un faux manque.
  if (t.error || a.error || p.error) throw new Error((t.error ?? a.error ?? p.error)!.message);
  if (!t.data?.start_date || !t.data.end_date) return null;
  const missing = findMissing(t.data, a.data as Act[], p.data as Plan[], day);
  if (spaced && !missing.some((m) => m.kind === 'opening')) {
    if (arrival(p.data as Plan[], a.data as Act[], [], day)) return null; // une notification d'arrivée suit une heure plus tard
    const since = new Date(Date.now() - everyDays(t.data.start_date, day) * 864e5 + 36e5).toISOString();
    const { data, error } = await db.from('push_events').select('id').eq('trip_id', tripId).eq('kind', 'reminder').eq('delivered', true).gt('created_at', since).limit(1);
    if (error) throw new Error(error.message);
    if (data.length) return null;
  }
  return reminderNotice(t.data, missing);
}

const nameOf = async (user: string | null): Promise<string | null> =>
  user ? (await db.from('profiles').select('name').eq('id', user).maybeSingle()).data?.name ?? null : null;

/** Texte de la notification ; `to` est une personne à prévenir (le texte d'une dépense dépend de qui la lit). */
async function notice(e: Event, to: string): Promise<Notice | null> {
  const day = e.for_day ?? new Date().toISOString().slice(0, 10);
  if (e.kind === 'reminder') return reminder(e.trip_id!, day, true);
  if (e.kind === 'test') {
    // L'essai montre le vrai rappel du prochain voyage quand il y en a un.
    const { data: m } = await db.from('island_members').select('island_id').eq('user_id', e.actor!);
    const { data: t } = await db.from('trips').select('id').in('island_id', (m ?? []).map((x) => x.island_id))
      .eq('status', 'upcoming').gte('end_date', day).order('start_date').limit(1);
    return (t?.[0] && await reminder(t[0].id, day, false)) || testNotice();
  }
  if (e.kind === 'message') {
    const { data: m } = await db.from('messages').select('body, user_id').eq('id', e.ref_id!).maybeSingle();
    if (!m) return null; // message supprimé entre-temps
    const { data: p } = await db.from('profiles').select('name').eq('id', m.user_id).maybeSingle();
    return messageNotice(p?.name ?? null, m.body, e.trip_id!);
  }
  if (e.kind === 'stamp') {
    const { data: a } = await db.from('activities').select('title, done').eq('id', e.ref_id!).maybeSingle();
    return a?.done ? stampNotice(await nameOf(e.actor), a, e.trip_id!) : null; // décochée entre-temps
  }
  if (e.kind === 'expense') {
    const { data: x } = await db.from('expenses').select('kind, title, amount, paid_by, for_user, day').eq('id', e.ref_id!).maybeSingle();
    return x ? expenseNotice(await nameOf(e.actor), x, to, e.trip_id!) : null;
  }
  if (e.kind === 'countdown') {
    const { data: t } = await db.from('trips').select('id, title, start_date').eq('id', e.trip_id!).maybeSingle();
    return t?.start_date ? countdownNotice(t, day) : null;
  }
  if (e.kind === 'arrival') {
    const [p, a, i] = await Promise.all([
      db.from('day_plans').select('day, city').eq('trip_id', e.trip_id!),
      db.from('activities').select('*').eq('trip_id', e.trip_id!),
      db.from('ideas').select('city').eq('trip_id', e.trip_id!).eq('matched', false)
    ]);
    if (p.error || a.error || i.error) throw new Error((p.error ?? a.error ?? i.error)!.message);
    const here = arrival(p.data as Plan[], a.data as Act[], i.data, day);
    return here && arrivalNotice(here, e.trip_id!);
  }
  const { data: i } = await db.from('ideas').select('title, day').eq('id', e.ref_id!).maybeSingle();
  return i ? matchNotice(i, e.trip_id!) : null;
}

async function recipients(e: Event): Promise<string[]> {
  const { data, error } = await db.rpc('push_targets', { p_kind: e.kind, p_trip: e.trip_id, p_actor: e.actor });
  if (error) throw new Error(error.message);
  return (data ?? []) as string[];
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (req.method === 'GET') return reply({ key: (await vapidKeys()).publicKey });
    if (req.method !== 'POST') return reply({ error: 'Méthode refusée.' }, 405);
    const id = (await req.json().catch(() => null))?.event;
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) return reply({ error: 'Requête invalide.' }, 400);
    // Réservé d'un seul coup : un événement ne part jamais deux fois.
    const { data: e, error } = await db.from('push_events').update({ sent_at: new Date().toISOString() })
      .eq('id', id).is('sent_at', null).select('id, kind, trip_id, ref_id, actor, for_day').maybeSingle();
    if (error) throw new Error(error.message);
    if (!e) return reply({ ok: true });
    const users = await recipients(e);
    const n = users.length ? await notice(e, users[0]) : null; // une île = deux membres : tous les autres types ont le même texte pour chacun
    if (!n) return reply({ ok: true });
    const { data: subs, error: sErr } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').in('user_id', users);
    if (sErr) throw new Error(sErr.message);
    const keys = await vapidKeys();
    const codes = await Promise.all((subs ?? []).map(async (s) => {
      const status = await sendPush(s, { ...n, id: e.id }, keys, Deno.env.get('SUPABASE_URL')!)
        .catch((x) => { console.error('push', String(x)); return 0; }); // un appareil en échec ne bloque pas les autres
      console.log('envoi', e.kind, new URL(s.endpoint).hostname, status);
      if (status === 404 || status === 410) await db.from('push_subscriptions').delete().eq('id', s.id);
      return status;
    }));
    if (codes.some((c) => c >= 200 && c < 300)) await db.from('push_events').update({ delivered: true }).eq('id', e.id);
    return reply({ ok: true });
  } catch (e) {
    console.error('push', String(e));
    return reply({ error: 'Envoi impossible.' }, 500);
  }
});
