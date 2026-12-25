// Notifications push. Deux appels :
//  - GET : la clé publique d'envoi, à donner au téléphone pour s'abonner (créée au premier appel) ;
//  - POST { event } : appel de la base (migration v0.15) après un message ou un match.
// Déployée sans contrôle JWT : l'identifiant d'un événement est imprévisible, ne sert qu'une fois,
// et la réponse ne révèle rien. Le destinataire et le texte viennent toujours de la base.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { newVapidKeys, sendPush, type VapidKeys } from './webpush.ts';
import { matchNotice, messageNotice, testNotice, type Notice } from './text.ts';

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

type Event = { id: string; kind: string; trip_id: string | null; ref_id: string | null; actor: string | null };

async function notice(e: Event): Promise<Notice | null> {
  if (e.kind === 'test') return testNotice();
  if (e.kind === 'message') {
    const { data: m } = await db.from('messages').select('body, user_id').eq('id', e.ref_id!).maybeSingle();
    if (!m) return null; // message supprimé entre-temps
    const { data: p } = await db.from('profiles').select('name').eq('id', m.user_id).maybeSingle();
    return messageNotice(p?.name ?? null, m.body, e.trip_id!);
  }
  const { data: i } = await db.from('ideas').select('title, day').eq('id', e.ref_id!).maybeSingle();
  return i ? matchNotice(i, e.trip_id!) : null;
}

async function recipients(e: Event): Promise<string[]> {
  if (e.kind === 'test') return e.actor ? [e.actor] : [];
  const { data: t } = await db.from('trips').select('island_id').eq('id', e.trip_id!).maybeSingle();
  if (!t) return [];
  const { data: m } = await db.from('island_members').select('user_id').eq('island_id', t.island_id);
  return (m ?? []).map((x) => x.user_id as string).filter((id) => id !== e.actor);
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
      .eq('id', id).is('sent_at', null).select('id, kind, trip_id, ref_id, actor').maybeSingle();
    if (error) throw new Error(error.message);
    if (!e) return reply({ ok: true });
    const [n, users] = await Promise.all([notice(e), recipients(e)]);
    if (!n || !users.length) return reply({ ok: true });
    const { data: subs, error: sErr } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').in('user_id', users);
    if (sErr) throw new Error(sErr.message);
    const keys = await vapidKeys();
    await Promise.all((subs ?? []).map(async (s) => {
      const status = await sendPush(s, { ...n, id: e.id }, keys, Deno.env.get('SUPABASE_URL')!)
        .catch((x) => { console.error('push', String(x)); return 0; }); // un appareil en échec ne bloque pas les autres
      console.log('envoi', e.kind, new URL(s.endpoint).hostname, status);
      if (status === 404 || status === 410) await db.from('push_subscriptions').delete().eq('id', s.id);
    }));
    return reply({ ok: true });
  } catch (e) {
    console.error('push', String(e));
    return reply({ error: 'Envoi impossible.' }, 500);
  }
});
