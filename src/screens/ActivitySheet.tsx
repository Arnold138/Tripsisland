import { useEffect, useRef, useState } from 'react';
import { supabase, type Activity, type Booking, type Place, type Ticket } from '../lib/supabase';
import { dirLink } from '../lib/logic';
import { bookingState, cleanUrl, fromLocalInput, toLocalInput } from '../lib/booking';
import { TicketEditor } from './Tickets';
import { useOffline } from '../lib/offline';

type Props = { tripId: string; days: string[]; day: string | null; activity?: Activity | null; tickets: Ticket[]; onTickets: () => void; onClose: () => void };

const dayLabel = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

export default function ActivitySheet({ tripId, days, day, activity, tickets, onTickets, onClose }: Props) {
  const offline = useOffline();
  const [title, setTitle] = useState(activity?.title ?? '');
  const [d, setD] = useState<string>(activity ? activity.day ?? '' : day ?? '');
  const [time, setTime] = useState(activity?.time ?? '');
  const [notes, setNotes] = useState(activity?.notes ?? '');
  const [why, setWhy] = useState(activity?.why ?? '');
  const [booking, setBooking] = useState<Booking | null>(activity?.booking ?? null); // vide tant qu'on n'y touche pas
  const [opens, setOpens] = useState(toLocalInput(activity?.booking_opens_at));
  const [link, setLink] = useState(activity?.booking_url ?? '');
  const shown = bookingState({ booking, notes });
  const [place, setPlace] = useState<Pick<Place, 'id' | 'address' | 'lat' | 'lon'> | null>(
    activity?.place_id ? { id: activity.place_id, address: activity.address ?? '', lat: activity.lat, lon: activity.lon } : null);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const timer = useRef<number>();

  // Recherche de lieux réels, avec un délai pour économiser les appels.
  useEffect(() => {
    window.clearTimeout(timer.current);
    if (q.trim().length < 3) { setResults([]); return; }
    timer.current = window.setTimeout(async () => {
      setSearching(true);
      const { data, error } = await supabase.functions.invoke('places-search', { body: { query: q } });
      setSearching(false);
      if (error) {
        let m: string | null = null;
        try { m = (await (error as { context?: Response }).context?.json())?.error ?? null; } catch { /* corps illisible */ }
        setErr(m ?? 'Recherche indisponible pour le moment.'); return;
      }
      setErr(data?.error ?? null);
      setResults(data?.places ?? []);
    }, 600);
    return () => window.clearTimeout(timer.current);
  }, [q]);

  const pick = (p: Place) => { setTitle(p.name); setPlace(p); setQ(''); setResults([]); };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setErr('Donne un nom à l’activité.'); return; }
    const url = cleanUrl(link);
    if (link.trim() && !url) { setErr('Le lien de réservation doit être une adresse web.'); return; }
    const row = {
      title: title.trim(), day: d || null, time: time || null, notes: notes.trim() || null, why: why.trim() || null,
      place_id: place?.id ?? null, address: place?.address ?? null, lat: place?.lat ?? null, lon: place?.lon ?? null,
      booking, booking_opens_at: fromLocalInput(opens), booking_url: url,
      // Sans lieu choisi, la carte le cherchera une fois à partir du nom.
      geo_tried: place?.lat != null || (activity?.title === title.trim() && !!activity?.geo_tried),
      updated_at: new Date().toISOString()
    };
    const { error } = activity
      ? await supabase.from('activities').update(row).eq('id', activity.id)
      : await supabase.from('activities').insert({ ...row, trip_id: tripId });
    if (error) setErr(error.message); else onClose();
  };
  const remove = async () => {
    if (!activity) return;
    const { error } = await supabase.from('activities').delete().eq('id', activity.id);
    if (error) { setErr(error.message); return; }
    // Les billets partent avec l'activité : on enlève aussi leurs fichiers.
    if (tickets.length) await supabase.storage.from('tickets').remove(tickets.map((t) => t.path));
    onClose();
  };

  return (
    <>
      <div className="sheet-back" onClick={onClose} />
      <form className="sheet" onSubmit={save} aria-label={activity ? 'Modifier l’activité' : 'Ajouter une activité'}>
        <h2>{activity ? 'Modifier' : 'Ajouter une activité'}</h2>

        <div className="field"><label htmlFor="aq">Rechercher un lieu</label>
          <input id="aq" className="input" type="search" placeholder="Ramen Shibuya, Fushimi Inari, onsen…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {searching && <p className="mono" style={{ margin: 0 }}>Recherche…</p>}
        {results.map((p) => (
          <button type="button" key={p.id} className="result" onClick={() => pick(p)}>
            <span className="dot" style={{ background: p.status === 'OPERATIONAL' ? 'var(--ok)' : 'var(--alert)' }} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <b style={{ display: 'block', fontSize: 15 }}>{p.name}</b>
              <span style={{ fontSize: 12, color: 'var(--muted)' }}>{p.type ? p.type + ' · ' : ''}{p.status && p.status !== 'OPERATIONAL' ? 'Fermé · ' : ''}{p.address}</span>
            </span>
          </button>
        ))}

        <div className="field"><label htmlFor="at">Activité</label>
          <input id="at" className="input" placeholder="ou écris-la toi-même" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        {place?.address && <p className="mono" style={{ margin: 0, textTransform: 'none' }}>Adresse · {place.address}</p>}
        <div className="row">
          <div className="field" style={{ flex: 2 }}><label htmlFor="ad">Jour</label>
            <select id="ad" className="input" value={d} onChange={(e) => setD(e.target.value)}>
              <option value="">À placer plus tard</option>
              {days.map((x, i) => <option key={x} value={x}>J{i + 1} · {dayLabel(x)}</option>)}
            </select></div>
          <div className="field" style={{ flex: 1 }}><label htmlFor="ah">Heure</label>
            <input id="ah" className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></div>
        </div>
        <div className="field"><label htmlFor="an">Notes</label>
          <input id="an" className="input" placeholder="Conseil, réservation, prix…" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
        <div className="field"><label id="ab">Réservation</label>
          <div className="tabs" role="group" aria-labelledby="ab">
            {([['none', 'Aucune'], ['todo', 'À réserver'], ['booked', 'Réservé']] as [Booking, string][]).map(([v, l]) => (
              <button key={v} type="button" aria-pressed={shown === v} onClick={() => setBooking(v)}>{l}</button>
            ))}
          </div></div>
        {shown === 'todo' && (
          <>
            <div className="field"><label htmlFor="ao">Ouverture des ventes (heure de ton téléphone)</label>
              <input id="ao" className="input" type="datetime-local" value={opens} onChange={(e) => setOpens(e.target.value)} /></div>
            <div className="field"><label htmlFor="al">Lien pour réserver</label>
              <input id="al" className="input" type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} /></div>
          </>
        )}
        {activity
          ? <TicketEditor activity={activity} tickets={tickets} onChange={onTickets} />
          : <p className="sub" style={{ margin: 0, fontSize: 14 }}>Billet ou QR code : ajoute d’abord l’activité, puis touche-la pour le joindre.</p>}
        <div className="field"><label htmlFor="aw">Pourquoi (bouton i)</label>
          <textarea id="aw" className="input area" rows={3} placeholder="Pourquoi ici, pourquoi ce jour-là…" value={why} onChange={(e) => setWhy(e.target.value)} /></div>
        {err && <p className="err" role="alert">{err}</p>}
        {offline && <p className="sub" role="status" style={{ margin: 0 }}>Pas de réseau : tu peux lire, mais pas enregistrer.</p>}
        <button className="btn" disabled={offline}>{activity ? 'Enregistrer' : 'Ajouter'}</button>
        {activity && (
          <div className="row">
            <a className="btn ghost sm" href={dirLink(activity)} target="_blank" rel="noopener">Itinéraire</a>
            <button type="button" className="btn danger sm" disabled={offline} onClick={remove}>Supprimer</button>
          </div>
        )}
      </form>
    </>
  );
}
