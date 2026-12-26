import { useCallback, useEffect, useRef, useState } from 'react';
import { storedUserId, supabase, type Island, type Profile, type Trip } from './lib/supabase';
import { rememberInviteFromUrl, takePendingInvite } from './lib/logic';
import { clearSnapshots, readSnapshot, refreshAll, useOffline, useRefresh, writeSnapshot } from './lib/offline';
import { authed, readTrip } from './lib/tripdata';
import { forgetTickets } from './lib/tickets';
import { clearNotifications, keepPush, onOpenRequest, rememberOpenFromUrl, type OpenRequest } from './lib/push';
import Login from './screens/Login';
import IslandScreen from './screens/Island';
import Tastes from './screens/Tastes';
import Home from './screens/Home';
import TripScreen, { type Screen, type Tab } from './screens/Trip';

rememberInviteFromUrl();
rememberOpenFromUrl();

type IslandCopy = { island: Island; profiles: Profile[] };

export type Ctx = { me: Profile; partner: Profile | null; island: Island; reload: () => void };

export default function App() {
  // On démarre sur la copie du téléphone, sans attendre le réseau.
  const [userId, setUserId] = useState<string | null | undefined>(() => storedUserId() ?? undefined);
  const [copy] = useState(() => (userId ? readSnapshot<IslandCopy>(userId, 'ile')?.data : undefined));
  const [island, setIsland] = useState<Island | null | undefined>(copy?.island);
  const [profiles, setProfiles] = useState<Profile[]>(copy?.profiles ?? []);
  const offline = useOffline();
  const [joinError, setJoinError] = useState<string | null>(null);
  const [view, setView] = useState<'home' | 'tastes'>('home');
  const [openTrip, setOpenTrip] = useState<{ trip: Trip; tab?: Tab; day?: string | null; screen?: Screen; n?: number } | null>(null);
  const [asked, setAsked] = useState<OpenRequest | null>(null); // notification touchée
  const opens = useRef(0);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      if (s) { setUserId(s.user.id); if (e === 'TOKEN_REFRESHED') setTimeout(refreshAll); return; }
      // Session absente : soit vraiment déconnecté, soit expirée sans réseau pour la renouveler.
      const kept = storedUserId();
      if (!kept) { clearSnapshots(); forgetTickets(); setIsland(undefined); }
      setUserId(kept);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const load = useCallback(async () => {
    if (!userId || !(await authed())) return;
    const pending = takePendingInvite();
    if (pending) {
      const { error } = await supabase.rpc('join_island', { p_code: pending });
      setJoinError(error ? error.message : null);
    }
    const { data: mem, error: memError } = await supabase.from('island_members').select('island_id').eq('user_id', userId).limit(1);
    if (memError) return; // réseau coupé : on garde ce qui est affiché
    const id = mem?.[0]?.island_id;
    if (!id) { setIsland(null); return; }
    const [{ data: isl }, { data: members }] = await Promise.all([
      supabase.from('islands').select('*').eq('id', id).single(),
      supabase.from('island_members').select('user_id').eq('island_id', id)
    ]);
    const ids = (members ?? []).map((m) => m.user_id);
    const { data: profs } = await supabase.from('profiles').select('*').in('id', ids);
    if (!isl || !profs) return;
    setIsland(isl as Island);
    setProfiles(profs as Profile[]);
    writeSnapshot<IslandCopy>(userId, 'ile', { island: isl as Island, profiles: profs as Profile[] });
  }, [userId]);

  useEffect(() => { load(); }, [load]);
  useRefresh(load);

  const islandId = island?.id;
  // Synchro temps réel : arrivée du binôme, changement de goûts.
  useEffect(() => {
    if (!islandId) return;
    const ch = supabase.channel('island-' + islandId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'island_members', filter: `island_id=eq.${islandId}` }, load)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [islandId, load]);

  // Notifications : abonnement tenu à jour, et ouverture du bon écran quand on en touche une.
  useEffect(() => { if (userId && islandId) keepPush(userId); }, [userId, islandId]);
  useEffect(() => {
    const clear = () => { if (document.visibilityState === 'visible') clearNotifications(); };
    clear();
    document.addEventListener('visibilitychange', clear);
    const stop = onOpenRequest(setAsked);
    return () => { document.removeEventListener('visibilitychange', clear); stop(); };
  }, []);
  useEffect(() => {
    if (!asked || !userId || !islandId) return;
    let live = true;
    const show = (trip: Trip | null | undefined) => {
      if (!live) return;
      setAsked(null);
      if (!trip) return;
      const { tab, day } = asked, n = ++opens.current;
      setView('home');
      setOpenTrip(tab === 'stamps' || tab === 'expenses' || tab === 'line' ? { trip, tab: 'now', screen: { name: tab, day }, n } : { trip, tab, day: day ?? (tab === 'days' ? null : undefined), n });
    };
    const kept = readTrip(userId, asked.trip)?.data.trip;
    if (kept) show(kept);
    else supabase.from('trips').select('*').eq('id', asked.trip).maybeSingle().then(({ data }) => show(data as Trip | null));
    return () => { live = false; };
  }, [asked, userId, islandId]);

  if (userId === undefined) return null;
  if (!userId) return <Login />;
  if (island === undefined) return offline ? (
    <main className="screen">
      <p className="brand"><i aria-hidden="true" />TripIsland</p>
      <h1 className="h1">Pas de réseau.</h1>
      <p className="sub">Ouvre l’app une fois avec du réseau : ton programme sera ensuite lisible partout.</p>
    </main>
  ) : null;

  const me = profiles.find((p) => p.id === userId);
  const partner = profiles.find((p) => p.id !== userId) ?? null;
  if (!island || !me || !partner) return <IslandScreen island={island ?? null} me={me ?? null} error={joinError} onDone={load} />;

  const ctx: Ctx = { me, partner, island, reload: load };
  if (view === 'tastes' || me.tastes.length === 0) return <Tastes ctx={ctx} onDone={() => setView('home')} />;
  if (openTrip) return <TripScreen key={openTrip.trip.id + (openTrip.tab ?? '') + (openTrip.day ?? '') + (openTrip.n ?? '')} ctx={ctx} trip={openTrip.trip} initialTab={openTrip.tab} initialDay={openTrip.day} screen={openTrip.screen} onBack={() => setOpenTrip(null)} />;
  return <Home ctx={ctx} onTastes={() => setView('tastes')} onOpen={(trip, tab, day) => setOpenTrip({ trip, tab, day })} />;
}
