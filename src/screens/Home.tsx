import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { supabase, type Trip } from '../lib/supabase';
import { countdown, dateRange, homeTrips, totals } from '../lib/home';
import { clearSnapshots, readSnapshot, useOffline, useRefresh, useToday, writeSnapshot } from '../lib/offline';
import { authed, fetchTrip, readTrip } from '../lib/tripdata';
import { bookingGroups } from '../lib/booking';
import { fetchCitySpots, type CitySpot } from '../lib/cities';
import OfflineBar from './OfflineBar';
import TripForm from './TripForm';
import Settings from './Settings';
import Search from './Search';
import Sheet from './Sheet';
import Icon from './Icon';
import Sling from './Sling';
import type { PlanetHandle } from './Planet';
import type { Tab } from './Trip';
import type { Ctx } from '../App';

const Planet = lazy(() => import('./Planet'));
const CityPage = lazy(() => import('./CityPage'));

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

  const [spots, setSpots] = useState<CitySpot[]>([]);
  const [spot, setSpot] = useState<CitySpot | null>(null);
  const [index, setIndex] = useState(0);
  const [, setCopied] = useState(0); // les copies des voyages viennent d'être mises à jour
  const cards = useRef<HTMLDivElement>(null), planet = useRef<PlanetHandle>(null);
  const [floor, setFloor] = useState(0);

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
    setCopied((n) => n + 1);
    if (list.length) fetchCitySpots(list.map((t) => t.id)).then(setSpots, () => { /* les photos déjà affichées restent */ });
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
  const order = [...(next ? [next] : []), ...later, ...past];
  const shown = order[index] ?? null;
  const placed = useMemo(() => trips.filter((t) => t.lat != null && t.lon != null).map((t) => ({ id: t.id, name: t.title, lat: t.lat!, lon: t.lon!, color: t.color })), [trips]);
  const openTrip = (id: string) => { const t = trips.find((x) => x.id === id); if (t) onOpen(t); };

  // Le globe se cale au-dessus des cartes, quelle que soit la taille du téléphone.
  useEffect(() => {
    const el = cards.current; if (!el) return;
    const measure = () => setFloor(el.getBoundingClientRect().top - el.closest('.home')!.getBoundingClientRect().top + 14);
    measure(); const ro = new ResizeObserver(measure); ro.observe(el); ro.observe(document.documentElement);
    return () => ro.disconnect();
  }, [offline]);

  const onScroll = () => {
    const el = cards.current; if (!el) return;
    const mid = el.scrollLeft + el.clientWidth / 2, gap = (c: Element) => Math.abs((c as HTMLElement).offsetLeft + (c as HTMLElement).offsetWidth / 2 - mid);
    const list = Array.from(el.children); setIndex(list.indexOf(list.reduce((a, b) => (gap(b) < gap(a) ? b : a))));
  };
  const step = (n: number) => cards.current?.children[Math.max(0, Math.min(order.length, index + n))]?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });

  /** La seule chose à savoir sur ce voyage, en bas de sa carte. */
  const hint = (t: Trip): string => {
    if (past.includes(t)) {
      const mine = spots.filter((s) => s.tripId === t.id), ph = mine.reduce((n, s) => n + s.photos, 0), st = mine.reduce((n, s) => n + s.stamps, 0);
      return [ph ? `${ph} photo${ph > 1 ? 's' : ''}` : '', st ? `${st} tampon${st > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ') || 'Revoir le voyage';
    }
    const acts = readTrip(me.id, t.id)?.data.acts ?? [];
    const book = bookingGroups(acts).open.length, loose = acts.filter((a) => !a.day).length;
    if (book) return `${book} chose${book > 1 ? 's' : ''} à réserver`;
    return loose ? `${loose} lieu${loose > 1 ? 'x' : ''} à placer` : 'Ouvrir le voyage';
  };
  const card = (key: string, open: () => void, kicker: string, title: string, sub: string, foot: ReactNode, icon: 'next' | 'plus', disabled = false) => (
    <button key={key} className="trip glass" disabled={disabled} onClick={open}>
      <small>{kicker}</small><b>{title}</b><em>{sub}</em>
      <span>{foot}<Icon name={icon} size={20} /></span>
    </button>
  );

  return (
    <main className="home">
      <Suspense fallback={null}>
        <Planet ref={planet} trips={placed} spots={spots} focus={shown?.id ?? null} floor={floor} paused={searching || settings || !!adding || !!spot} onTrip={openTrip} onSpot={setSpot} />
      </Suspense>
      <header className="home-top">
        <h1 className="h1">Vos voyages</h1>
        <button className="icon-btn glass" onClick={() => setSettings(true)} aria-label="Paramètres"><Icon name="gear" /></button>
      </header>
      <Sling onLaunch={() => planet.current?.fly()} />

      <div className="home-low">
        <OfflineBar at={copy?.at ?? null} />
        <div ref={cards} className="cards" role="group" aria-label="Voyages, à faire glisser" onScroll={onScroll}
          onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); } }}>
          {order.map((t) => past.includes(t)
            ? card(t.id, () => onOpen(t), 'Souvenir', t.title, dateRange(t.start_date, t.end_date), hint(t), 'next')
            : card(t.id, () => onOpen(t), t.title, countdown(t.start_date), dateRange(t.start_date, t.end_date), hint(t), 'next'))}
          {copy && card('add', () => setAdding('ask'), order.length ? 'Et ensuite ?' : 'Premier voyage', 'Où partir ?', 'À venir ou déjà fait', 'Ajouter un voyage', 'plus', offline)}
        </div>
        <div className="dock">
          <button className="find glass" disabled={offline} onClick={() => setSearching(true)}><Icon name="search" />Rechercher un lieu</button>
          <button className="add" disabled={offline} onClick={() => setAdding('ask')} aria-label="Ajouter un voyage"><Icon name="plus" size={24} /></button>
        </div>
      </div>

      {searching && <Search islandId={island.id} onClose={() => setSearching(false)} onShow={(id, day) => { const t = trips.find((x) => x.id === id); if (t) onOpen(t, 'days', day); }} />}
      {settings && <Settings userId={me.id} partnerName={partner?.name?.split(' ')[0] ?? 'ton binôme'} onClose={() => setSettings(false)}
        couple={{ initials: [(me.name ?? 'A')[0], (partner?.name ?? 'E')[0]], totals: trips.length ? totals(trips, photoPts.length) : '', onTastes }} />}
      {spot && <Suspense fallback={null}><CityPage spot={spot} onClose={() => setSpot(null)} onOpenTrip={openTrip} /></Suspense>}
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
