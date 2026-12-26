import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, type Activity, type Capture, type DayPlan, type Idea, type Message, type Swipe, type Ticket, type Trip as TripT } from '../lib/supabase';
import { tripDays } from '../lib/logic';
import { useOffline, useRefresh, useToday } from '../lib/offline';
import { fetchTrip, readTrip } from '../lib/tripdata';
import type { Expense } from '../lib/expenses';
import { geocodeActivity } from '../lib/geo';
import ActivitySheet from './ActivitySheet';
import ActivityDetails from './ActivityDetails';
import Bookings from './Bookings';
import Stamps, { StampHit } from './Stamps';
import TripForm from './TripForm';
import Search from './Search';
import Icon from './Icon';
import OfflineBar from './OfflineBar';
import NowTab from './tabs/NowTab';
import DaysTab from './tabs/DaysTab';
import MatchTab from './tabs/MatchTab';
import UsTab from './tabs/UsTab';
import type { Ctx } from '../App';

const MapTab = lazy(() => import('./tabs/MapTab'));

export type Tab = 'now' | 'days' | 'map' | 'match' | 'us';
/** Écran demandé par une notification. */
export type Screen = { name: 'stamps' | 'expenses' | 'line'; day?: string };
export type Presence = { tab: Tab; day: string | null; at: number } | null;
export type TripData = {
  ctx: Ctx; trip: TripT; days: string[]; acts: Activity[]; captures: Capture[]; plans: Record<string, DayPlan>; ideas: Idea[]; swipes: Swipe[]; messages: Message[]; expenses?: Expense[]; tickets: Ticket[];
  partnerName: string; partnerHere: Presence;
  go: (tab: Tab, day?: string | null) => void; edit: (a: Activity | 'new', day?: string | null) => void; show: (a: Activity) => void;
  openBookings: () => void; openStamps: () => void; reload: () => void; toggleDone: (a: Activity) => void; asked: { current: Screen | undefined };
};

export const TAB_LABEL: Record<Tab, string> = { now: 'Maintenant', days: 'Jours', map: 'Carte', match: 'Match', us: 'Nous' };
export const longDay = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
export const shortDay = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }).replace('.', '');

const byDay = (l: DayPlan[]): Record<string, DayPlan> => Object.fromEntries(l.map((x) => [x.day, x]));

export default function Trip({ ctx, trip: initial, onBack, initialTab, initialDay, screen }: { ctx: Ctx; trip: TripT; onBack: () => void; initialTab?: Tab; initialDay?: string | null; screen?: Screen }) {
  const { me, partner, island } = ctx;
  const [copy] = useState(() => readTrip(me.id, initial.id)); // affichée tout de suite, même sans réseau
  const [at, setAt] = useState<string | null>(copy?.at ?? null);
  const offline = useOffline();
  const today = useToday();
  const [trip, setTrip] = useState(initial);
  const [tab, setTab] = useState<Tab>(initialTab ?? 'now');
  const days = useMemo(() => tripDays(trip.start_date, trip.end_date), [trip.start_date, trip.end_date]);
  const [day, setDay] = useState<string | null>(() => {
    if (initialDay !== undefined) return initialDay;
    const all = tripDays(initial.start_date, initial.end_date);
    return all.includes(today) ? today : all[0] ?? null;
  });
  const [acts, setActs] = useState<Activity[]>(copy?.data.acts ?? []);
  const [captures, setCaptures] = useState<Capture[]>(copy?.data.captures ?? []);
  const [ideas, setIdeas] = useState<Idea[]>(copy?.data.ideas ?? []);
  const [swipes, setSwipes] = useState<Swipe[]>(copy?.data.swipes ?? []);
  const [messages, setMessages] = useState<Message[]>(copy?.data.messages ?? []);
  const [expenses, setExpenses] = useState<Expense[] | undefined>(copy?.data.expenses);
  const [plans, setPlans] = useState<Record<string, DayPlan>>(() => byDay(copy?.data.plans ?? []));
  const [tickets, setTickets] = useState<Ticket[]>(copy?.data.tickets ?? []);
  const [bookings, setBookings] = useState(false);
  const [stamps, setStamps] = useState(screen?.name === 'stamps');
  const asked = useRef(screen); // servi une seule fois : revenir sur l'onglet ne le rouvre pas
  const [hit, setHit] = useState<Activity | null>(null); // tampon qui vient de claquer
  const endHit = useCallback(() => setHit(null), []);
  const [sheet, setSheet] = useState<{ a: Activity | null; day: string | null } | null>(null);
  const [detail, setDetail] = useState<string | null>(null); // fiche de lecture ouverte
  const [editTrip, setEditTrip] = useState(false);
  const [searching, setSearching] = useState(false);
  const [partnerHere, setPartnerHere] = useState<Presence>(null);
  const presence = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const geoBusy = useRef(false);
  const partnerName = partner?.name?.split(' ')[0] ?? 'ton binôme';

  const load = useCallback(async () => {
    const got = await fetchTrip(me.id, trip.id);
    if (!got) return; // pas de réseau : on garde la copie affichée
    const { data } = got, list = data.acts;
    setAt(got.at);
    setTrip(data.trip);
    setTickets(data.tickets ?? []);
    setActs(list);
    setCaptures(data.captures);
    setPlans(byDay(data.plans));
    setIdeas(data.ideas);
    setSwipes(data.swipes);
    setMessages(data.messages);
    setExpenses(data.expenses);
    // Les lieux pas encore placés sur la carte sont cherchés une seule fois (5 max à la fois).
    if (!geoBusy.current) {
      const todo = list.filter((x) => x.lat == null && !x.geo_tried).slice(0, 5);
      if (todo.length) {
        geoBusy.current = true;
        for (const x of todo) await geocodeActivity(x, data.trip.title).catch(() => false);
        geoBusy.current = false;
      }
    }
  }, [trip.id, me.id]);
  useRefresh(load);

  useEffect(() => {
    load();
    const f = `trip_id=eq.${trip.id}`;
    const ch = supabase.channel('trip-' + trip.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'activities', filter: f }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'captures', filter: f }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ideas', filter: f }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: f }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'day_plans', filter: f }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses', filter: f }, load)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'expenses' }, load) // une suppression ne peut pas être filtrée par voyage
      .on('postgres_changes', { event: '*', schema: 'public', table: 'swipes' }, load)
      // Sans filtre : Supabase ne sait pas filtrer les suppressions (la lecture reste protégée par RLS).
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, load)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'trips', filter: `id=eq.${trip.id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [trip.id, load]);

  const partnerId = partner?.id;
  // Présence en direct : chacun voit où est l'autre dans l'app.
  useEffect(() => {
    const ch = supabase.channel('here-' + trip.id, { config: { presence: { key: me.id } } });
    ch.on('presence', { event: 'sync' }, () => {
      const st = ch.presenceState<{ tab: Tab; day: string | null; at: number }>();
      const p = partnerId ? st[partnerId]?.[0] : undefined;
      setPartnerHere(p ? { tab: p.tab, day: p.day, at: p.at } : null);
    }).subscribe((s) => { if (s === 'SUBSCRIBED') ch.track({ tab: 'now', day: null, at: Date.now() }); });
    presence.current = ch;
    supabase.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', me.id).then(() => {});
    return () => { supabase.removeChannel(ch); presence.current = null; };
  }, [trip.id, me.id, partnerId]);
  useEffect(() => { presence.current?.track({ tab, day: tab === 'days' || tab === 'map' ? day : null, at: Date.now() }); }, [tab, day]);

  useEffect(() => { if (day && days.length && !days.includes(day)) setDay(days[0]); }, [days, day]);

  // Après minuit, l'écran resté sur « aujourd'hui » passe au jour suivant.
  const lastToday = useRef(today);
  useEffect(() => {
    const before = lastToday.current;
    lastToday.current = today;
    if (before !== today && days.includes(today)) setDay((d) => (d === before ? today : d));
  }, [today, days]);

  const go = (t: Tab, d?: string | null) => { setDetail(null); if (d !== undefined) setDay(d); setTab(t); window.scrollTo({ top: 0 }); };
  const toggleDone = async (a: Activity) => {
    if (offline) return;
    setDetail(null);
    setHit(a.done ? null : { ...a, done: true, done_at: new Date().toISOString() });
    setActs((l) => l.map((x) => (x.id === a.id ? { ...x, done: !a.done, done_at: a.done ? null : new Date().toISOString() } : x))); // réponse immédiate
    const { error } = await supabase.from('activities').update({ done: !a.done, done_at: a.done ? null : new Date().toISOString() }).eq('id', a.id);
    if (error) { setHit(null); setActs((l) => l.map((x) => (x.id === a.id ? a : x))); } // non enregistré : on remet comme avant
  };
  const data: TripData = {
    ctx, trip, days, acts, captures, plans, ideas, swipes, messages, expenses, tickets, partnerName, partnerHere, go,
    show: (a) => setDetail(a.id),
    edit: (a, d) => { setDetail(null); setSheet({ a: a === 'new' ? null : a, day: d === undefined ? day : d }); }, openBookings: () => setBookings(true), openStamps: () => setStamps(true), reload: load, toggleDone, asked
  };
  const shown = acts.find((a) => a.id === detail);
  const myVoted = new Set(swipes.filter((s) => s.user_id === me.id).map((s) => s.idea_id));
  const toSwipe = ideas.filter((i) => !i.matched && !myVoted.has(i.id)).length;
  const fmt = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

  return (
    <main className="screen trip-screen">
      <header className="trip-head">
        <button className="icon-btn" onClick={onBack} aria-label="Retour aux voyages"><Icon name="back" /></button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1><span className="dot" style={{ width: 10, height: 10, background: trip.color }} />{trip.title}</h1>
          <p className="trip-dates">{trip.start_date && trip.end_date ? `${fmt(trip.start_date)} → ${fmt(trip.end_date)}` : 'Dates à définir'}</p>
        </div>
        <button className={'here' + (partnerHere ? ' on' : '')} onClick={() => go('us')} aria-label={partnerHere ? `${partnerName} est dans l'app` : `${partnerName} n'est pas connectée`}>
          <span className="avatar sm" style={{ background: 'var(--partner)', color: '#fff' }}>{partnerName[0]?.toUpperCase()}</span>
        </button>
        <button className="icon-btn" disabled={offline} onClick={() => setSearching(true)} aria-label="Rechercher un lieu à ajouter"><Icon name="search" /></button>
        <button className="icon-btn" disabled={offline} onClick={() => setEditTrip(true)} aria-label="Modifier le voyage"><Icon name="edit" /></button>
      </header>
      <OfflineBar at={at} />
      {partnerHere && !offline && (
        <button className="here-bar" onClick={() => go(partnerHere.tab, partnerHere.day ?? day)}>
          <i /> {partnerName} est là · {TAB_LABEL[partnerHere.tab]}{partnerHere.day ? ' · ' + shortDay(partnerHere.day) : ''} <span>Rejoindre ›</span>
        </button>
      )}

      {tab === 'now' && <NowTab d={data} />}
      {tab === 'days' && <DaysTab d={data} day={day} setDay={setDay} />}
      {tab === 'map' && <Suspense fallback={<div className="map-box" />}><MapTab d={data} day={day} setDay={setDay} /></Suspense>}
      {tab === 'match' && <MatchTab d={data} />}
      {tab === 'us' && <UsTab d={data} />}

      <nav className="tabbar" aria-label="Sections du voyage">
        {([['now', trip.status === 'past' ? 'photo' : 'now'], ['days', 'days'], ['map', 'map'], ['match', 'heart'], ['us', 'chat']] as [Tab, string][]).map(([t, ic]) => (
          <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)}>
            <Icon name={ic} size={22} />
            <span>{t === 'now' && trip.status === 'past' ? 'Souvenirs' : TAB_LABEL[t]}</span>
            {t === 'match' && toSwipe > 0 && <b className="badge">{toSwipe}</b>}
            {t === 'us' && partnerHere && <b className="badge live" aria-label="en ligne" />}
          </button>
        ))}
      </nav>

      {bookings && <Bookings d={data} onClose={() => setBookings(false)} />}
      {stamps && <Stamps d={data} onClose={() => setStamps(false)} />}
      {hit && <StampHit a={hit} onClose={endHit} onOpen={() => { setHit(null); setStamps(true); }} />}
      {shown && <ActivityDetails key={shown.id} a={shown} d={data} onClose={() => setDetail(null)} />}
      {sheet && <ActivitySheet tripId={trip.id} days={days} day={sheet.day} activity={sheet.a} tickets={tickets.filter((x) => x.activity_id === sheet.a?.id)} onTickets={load} onClose={() => { setSheet(null); load(); }} />}
      {searching && <Search islandId={island.id} tripId={trip.id} onClose={() => { setSearching(false); load(); }} onShow={(_id, d) => { setSearching(false); load(); go('days', d); }} />}
      {editTrip && <TripForm islandId={island.id} trip={trip} onClose={() => setEditTrip(false)} onDeleted={onBack} />}
    </main>
  );
}
