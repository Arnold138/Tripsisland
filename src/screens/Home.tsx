import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { supabase, type Trip } from '../lib/supabase';
import { daysUntil } from '../lib/logic';
import { clearSnapshots, readSnapshot, useOffline, useRefresh, useToday, writeSnapshot } from '../lib/offline';
import { authed, fetchTrip } from '../lib/tripdata';
import OfflineBar from './OfflineBar';
import TripForm from './TripForm';
import Settings from './Settings';
import Search from './Search';
import Icon from './Icon';
import Cord from './Cord';
import type { Tab } from './Trip';
import type { Ctx } from '../App';

const Globe = lazy(() => import('./Globe'));

type HomeCopy = { trips: Trip[]; photoPts: { lat: number; lon: number }[] };

const fmt = (d: string | null) => d ? new Date(d + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export default function Home({ ctx, onTastes, onOpen }: { ctx: Ctx; onTastes: () => void; onOpen: (t: Trip, tab?: Tab, day?: string | null) => void }) {
  const { island, me, partner } = ctx;
  const [copy, setCopy] = useState(() => readSnapshot<HomeCopy>(me.id, 'voyages'));
  const { trips, photoPts } = copy?.data ?? { trips: [], photoPts: [] };
  const offline = useOffline();
  useToday(); // le compte à rebours suit le jour du téléphone
  const [searching, setSearching] = useState(false);
  const [settings, setSettings] = useState(false);
  const [adding, setAdding] = useState<null | 'new' | 'past'>(null);
  const [focus, setFocus] = useState<string | null>(() => trips.find((t) => t.status === 'upcoming')?.id ?? trips[0]?.id ?? null);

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
    setFocus((f) => f ?? list.find((t) => t.status === 'upcoming')?.id ?? list[0]?.id ?? null);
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

  const upcoming = trips.filter((t) => t.status === 'upcoming');
  const past = trips.filter((t) => t.status === 'past');

  const card = (t: Trip) => (
    <button key={t.id} className="trip" onClick={() => onOpen(t)} style={{ border: 0, width: '100%', textAlign: 'left', background: t.status === 'past' ? 'var(--surface)' : 'var(--slab)', color: t.status === 'past' ? 'var(--ink)' : '#fff' }}>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span className="mono" style={{ color: t.status === 'past' ? 'var(--muted)' : '#B9B8B2' }}>{fmt(t.start_date)}{t.end_date ? ' → ' + fmt(t.end_date) : ''}</span>
        <b>{t.title}</b>
      </span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
        <span className="dot" style={{ background: t.color }} />
        {t.status === 'upcoming' && t.start_date ? (daysUntil(t.start_date) > 0 ? `Dans ${daysUntil(t.start_date)} j` : 'En cours') : 'Souvenir'}
        <span aria-hidden="true">›</span>
      </span>
    </button>
  );

  return (
    <main className="screen home">
      <Cord />
      <OfflineBar at={copy?.at ?? null} />
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <p className="brand" style={{ fontSize: 14 }}><i aria-hidden="true" />TripIsland</p>
            <button className="search-chip" disabled={offline} onClick={() => setSearching(true)} aria-label="Rechercher un lieu"><Icon name="search" size={16} /> Rechercher</button>
          </div>
          <h1 className="h1" style={{ marginTop: 8, fontSize: 34 }}>Vos voyages</h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div role="img" aria-label="Vous deux" style={{ display: 'flex' }}>
          <span className="avatar" style={{ width: 36, height: 36, fontSize: 14, boxShadow: '0 0 0 2px var(--bg)' }}>{(me.name ?? 'A')[0]}</span>
          <span className="avatar" style={{ width: 36, height: 36, fontSize: 14, marginLeft: -10, background: 'var(--partner)', color: '#fff', boxShadow: '0 0 0 2px var(--bg)' }}>{(partner?.name ?? 'E')[0]}</span>
        </div>
        <button className="icon-btn" onClick={() => setSettings(true)} aria-label="Paramètres"><Icon name="gear" /></button>
        </div>
      </header>

      <div style={{ marginTop: 8 }}>
        <Suspense fallback={<div className="globe" />}>
          <Globe pins={trips.filter((t) => t.lat != null && t.lon != null).map((t) => ({ id: t.id, name: t.title, lat: t.lat!, lon: t.lon!, color: t.color }))} photos={photoPts} focus={focus}
            onPick={(id) => { const t = trips.find((x) => x.id === id); if (t) onOpen(t); }} />
        </Suspense>
      </div>
      <div className="days" role="group" aria-label="Voir sur le globe" style={{ marginTop: 4 }}>
        {trips.map((t) => (
          <button key={t.id} className="chip" aria-pressed={focus === t.id} style={{ flex: 'none', ['--c' as string]: 'var(--ink)' }} onClick={() => setFocus(t.id)}>
            <span className="dot" style={{ background: t.color }} />{t.title}
          </button>
        ))}
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        {[['Pays', new Set(trips.map((t) => t.title)).size], ['Jours', trips.reduce((n, t) => n + (t.start_date && t.end_date ? Math.round((+new Date(t.end_date) - +new Date(t.start_date)) / 864e5) + 1 : 0), 0)], ['Photos', photoPts.length]].map(([k, v]) => (
          <div key={k} className="card" style={{ flex: 1, flexDirection: 'column', alignItems: 'center', gap: 0, padding: '10px 6px' }}>
            <b style={{ fontSize: 22, letterSpacing: '-.03em' }}>{v}</b><span className="mono" style={{ fontSize: 10 }}>{k}</span>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16 }}>
        {upcoming.length > 0 && <p className="mono" style={{ margin: 0 }}>À venir</p>}
        {upcoming.map(card)}
        {past.length > 0 && <p className="mono" style={{ margin: '12px 0 0' }}>Souvenirs</p>}
        {past.map(card)}
        <div className="row">
          <button className="btn ghost" style={{ borderStyle: 'dashed' }} disabled={offline} onClick={() => setAdding('new')}>+ Nouveau voyage</button>
          <button className="btn ghost" style={{ borderStyle: 'dashed' }} disabled={offline} onClick={() => setAdding('past')}>+ Ancien voyage</button>
        </div>
      </div>

      <div className="spacer" style={{ paddingTop: 20 }}>
        <div className="row">
          <button className="btn ghost sm" disabled={offline} onClick={onTastes}>Nos goûts</button>
          <button className="btn ghost sm" onClick={() => setSettings(true)}>Paramètres</button>
        </div>
        <p className="mono" style={{ textAlign: 'center', margin: '12px 0 0' }}>Version {__APP_VERSION__}</p>
      </div>
      {searching && <Search islandId={island.id} onClose={() => setSearching(false)} onShow={(id, day) => { const t = trips.find((x) => x.id === id); if (t) onOpen(t, 'days', day); }} />}
      {settings && <Settings userId={me.id} partnerName={partner?.name?.split(' ')[0] ?? 'ton binôme'} onClose={() => setSettings(false)} />}
      {adding && <TripForm islandId={island.id} past={adding === 'past'} onClose={() => setAdding(null)} onCreated={(t) => { if (t.status === 'past') onOpen(t); }} />}
    </main>
  );
}
