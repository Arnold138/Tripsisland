import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { supabase, type Trip } from '../lib/supabase';
import { countdown, dateRange, homeTrips, totals } from '../lib/home';
import { clearSnapshots, readSnapshot, useOffline, useRefresh, useToday, writeSnapshot } from '../lib/offline';
import { authed, fetchTrip } from '../lib/tripdata';
import OfflineBar from './OfflineBar';
import TripForm from './TripForm';
import Settings from './Settings';
import Search from './Search';
import Sheet from './Sheet';
import Icon from './Icon';
import Cord from './Cord';
import type { Tab } from './Trip';
import type { Ctx } from '../App';

const Globe = lazy(() => import('./Globe'));

type HomeCopy = { trips: Trip[]; photoPts: { lat: number; lon: number }[] };

export default function Home({ ctx, onTastes, onOpen }: { ctx: Ctx; onTastes: () => void; onOpen: (t: Trip, tab?: Tab, day?: string | null) => void }) {
  const { island, me, partner } = ctx;
  const [copy, setCopy] = useState(() => readSnapshot<HomeCopy>(me.id, 'voyages'));
  const { trips, photoPts } = copy?.data ?? { trips: [], photoPts: [] };
  const offline = useOffline();
  const today = useToday(); // le compte à rebours suit le jour du téléphone
  const [searching, setSearching] = useState(false);
  const [settings, setSettings] = useState(false);
  const [adding, setAdding] = useState<null | 'ask' | 'new' | 'past'>(null);

  const load = useCallback(async () => {
    if (!(await authed())) return;
    const { data } = await supabase.from('trips').select('*').eq('island_id', island.id).order('start_date');
    if (!data) return; // lecture impossible : la copie reste affichée
    const list = data as Trip[];
    let pts = readSnapshot<HomeCopy>(me.id, 'voyages')?.data.photoPts ?? [];
    const keep = () => { const next = { trips: list, photoPts: pts }; setCopy({ at: writeSnapshot(me.id, 'voyages', next), data: next }); };
    keep();
    if (list.length) {
      const { data: ph } = await supabase.from('photos').select('lat,lon').in('trip_id', list.map((t) => t.id)).not('lat', 'is', null).limit(500);
      if (ph) { pts = ph as { lat: number; lon: number }[]; keep(); }
    }
    // Les voyages à venir sont enregistrés d'avance, même jamais ouverts sur ce téléphone.
    clearSnapshots((k) => !k.includes(':voyage:') || list.some((t) => k === `${me.id}:voyage:${t.id}`));
    for (const t of list) if (t.status === 'upcoming') await fetchTrip(me.id, t.id);
  }, [island.id, me.id]);
  useRefresh(load);

  useEffect(() => {
    load();
    const ch = supabase.channel('trips-' + island.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trips', filter: `island_id=eq.${island.id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [island.id, load]);

  const { next, later, past } = homeTrips(trips, today);
  const focus = next?.id ?? past[0]?.id ?? null;

  const row = (t: Trip, info: string) => (
    <button key={t.id} onClick={() => onOpen(t)}>
      <i className="dot" aria-hidden="true" style={{ background: t.color }} />
      <span>{t.title}</span><em>{info}</em><Icon name="next" size={16} />
    </button>
  );

  return (
    <main className="screen home">
      <Cord />
      <header className="home-top">
        <h1 className="h1">Vos voyages</h1>
        <button className="icon-btn" onClick={() => setSettings(true)} aria-label="Paramètres"><Icon name="gear" /></button>
      </header>

      <Suspense fallback={<div className="globe" />}>
        <Globe pins={trips.filter((t) => t.lat != null && t.lon != null).map((t) => ({ id: t.id, name: t.title, lat: t.lat!, lon: t.lon!, color: t.color }))} photos={photoPts} focus={focus}
          onPick={(id) => { const t = trips.find((x) => x.id === id); if (t) onOpen(t); }} />
      </Suspense>
      <OfflineBar at={copy?.at ?? null} />

      {next && (
        <button className="trip next-trip" onClick={() => onOpen(next)}>
          <span>
            <small>{next.title}</small>
            <b>{countdown(next.start_date)}</b>
            <small>{dateRange(next.start_date, next.end_date)}</small>
          </span>
          <Icon name="next" size={24} />
        </button>
      )}
      {copy && !next && (
        <button className="trip next-trip" disabled={offline} onClick={() => setAdding('new')}>
          <span><b>Où partez-vous ?</b><small>Préparer un voyage</small></span>
          <Icon name="plus" size={24} />
        </button>
      )}

      {later.length > 0 && <section className="whole"><h3>Ensuite</h3>{later.map((t) => row(t, countdown(t.start_date)))}</section>}
      {past.length > 0 && <section className="whole"><h3>Souvenirs</h3>{past.map((t) => row(t, dateRange(t.start_date, t.end_date)))}</section>}
      <section className="whole" aria-label="Actions">
        <button disabled={offline} onClick={() => setSearching(true)}><Icon name="search" /><span>Rechercher un lieu</span><Icon name="next" size={16} /></button>
        <button disabled={offline} onClick={() => setAdding('ask')}><Icon name="plus" /><span>Ajouter un voyage</span><Icon name="next" size={16} /></button>
        <button disabled={offline} onClick={onTastes}><Icon name="heart" /><span>Nos goûts</span><Icon name="next" size={16} /></button>
      </section>

      <footer className="home-foot">
        <div role="img" aria-label="Vous deux">
          <span className="avatar sm">{(me.name ?? 'A')[0]}</span>
          <span className="avatar sm partner">{(partner?.name ?? 'E')[0]}</span>
        </div>
        <p>{trips.length > 0 && totals(trips, photoPts.length)}<small>Version {__APP_VERSION__}</small></p>
      </footer>

      {searching && <Search islandId={island.id} onClose={() => setSearching(false)} onShow={(id, day) => { const t = trips.find((x) => x.id === id); if (t) onOpen(t, 'days', day); }} />}
      {settings && <Settings userId={me.id} partnerName={partner?.name?.split(' ')[0] ?? 'ton binôme'} onClose={() => setSettings(false)} />}
      {adding === 'ask' && (
        <Sheet title="Ajouter un voyage" onClose={() => setAdding(null)}>
          <section className="whole in-sheet">
            <button onClick={() => setAdding('new')}><Icon name="days" /><span>Voyage à venir</span><Icon name="next" size={16} /></button>
            <button onClick={() => setAdding('past')}><Icon name="photo" /><span>Voyage déjà fait</span><Icon name="next" size={16} /></button>
          </section>
        </Sheet>
      )}
      {(adding === 'new' || adding === 'past') && <TripForm islandId={island.id} past={adding === 'past'} onClose={() => setAdding(null)} onCreated={(t) => { if (t.status === 'past') onOpen(t); }} />}
    </main>
  );
}
