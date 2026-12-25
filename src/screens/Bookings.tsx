import { useState } from 'react';
import { supabase, type Activity, type Booking } from '../lib/supabase';
import { bookingGroups, bookingState, cleanUrl, fmtOpening } from '../lib/booking';
import { useOffline } from '../lib/offline';
import Icon from './Icon';
import { longDay, type TripData } from './Trip';

/** Étiquette sur la carte d'une activité ; la toucher ouvre la fiche. */
export function BookingBadge({ a, onClick }: { a: Activity; onClick: () => void }) {
  const s = bookingState(a);
  if (s === 'none' || (s === 'todo' && a.done)) return null;
  const soon = s === 'todo' && a.booking_opens_at && new Date(a.booking_opens_at) > new Date();
  return (
    <button className={'book-badge ' + s} onClick={onClick}>
      {s === 'booked' ? <><Icon name="check" size={14} /> Réservé</> : soon ? `Ventes le ${fmtOpening(a.booking_opens_at!)}` : 'À réserver'}
    </button>
  );
}

/** Rappel « N à réserver », avec la prochaine ouverture des ventes. */
export function BookingBar({ d }: { d: TripData }) {
  const { open, soon, booked } = bookingGroups(d.acts);
  const n = open.length + soon.length;
  if (!n && !booked.length) return null;
  if (!n) return <button className="todo-bar calm" onClick={d.openBookings}><b>{booked.length}</b> réservé{booked.length > 1 ? 's' : ''}, rien à réserver <span>Voir ›</span></button>;
  return (
    <button className="todo-bar" onClick={d.openBookings}>
      <div><b>{n}</b> à réserver{soon[0] && <small>Prochaine ouverture : {fmtOpening(soon[0].booking_opens_at!)}</small>}</div> <span>Voir ›</span>
    </button>
  );
}

/** « À réserver » : ce qu'il reste à faire, ce qui ouvre bientôt, ce qui est réglé. Partagé en direct à deux. */
export default function Bookings({ d, onClose }: { d: TripData; onClose: () => void }) {
  const { open, soon, booked } = bookingGroups(d.acts);
  const offline = useOffline();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const set = async (a: Activity, booking: Booking) => {
    setBusy(a.id); setErr(null);
    const { error } = await supabase.from('activities').update({ booking, updated_at: new Date().toISOString() }).eq('id', a.id);
    setBusy(null);
    if (error) setErr('Enregistrement impossible, réessaie.'); else d.reload();
  };
  const row = (a: Activity, kind: 'open' | 'soon' | 'booked') => {
    const url = cleanUrl(a.booking_url ?? '');
    const files = d.tickets.filter((t) => t.activity_id === a.id).length;
    return (
      <article key={a.id} className="act2">
        <button className="act2-main" onClick={() => d.edit(a)} aria-label={`Modifier ${a.title}`}>
          <span className="act2-top"><span className="act2-time">{a.day ? longDay(a.day) : 'Sans jour'}{a.time ? ' · ' + a.time : ''}</span></span>
          <b>{a.title}</b>
          {kind === 'soon' && <span className="book-opens">Ventes le {fmtOpening(a.booking_opens_at!)}</span>}
          {kind !== 'booked' && a.notes && <span className="m clamp">{a.notes}</span>}
          {kind === 'booked' && files > 0 && <span className="where"><Icon name="ticket" size={15} />{files} billet{files > 1 ? 's' : ''} joint{files > 1 ? 's' : ''}</span>}
        </button>
        <div className="act2-actions">
          {kind === 'booked'
            ? <button className="pill" disabled={offline || busy === a.id} onClick={() => set(a, 'todo')}><Icon name="undo" size={18} /> Remettre à réserver</button>
            : <>
              {url && <a className="pill" href={url} target="_blank" rel="noopener noreferrer">Réserver ›</a>}
              <button className="pill dark" disabled={offline || busy === a.id} onClick={() => set(a, 'booked')}><Icon name="check" size={18} /> C’est réservé</button>
            </>}
        </div>
      </article>
    );
  };
  const section = (title: string, list: Activity[], kind: 'open' | 'soon' | 'booked') => list.length > 0 && (
    <section className="book-group" aria-label={title}>
      <div className="city-head"><h3>{title}</h3><span className="mono">{list.length}</span></div>
      {list.map((a) => row(a, kind))}
    </section>
  );
  return (
    <div className="search-screen book-screen" role="dialog" aria-modal="true" aria-label="À réserver">
      <header className="trip-head">
        <button className="icon-btn" onClick={onClose} aria-label="Fermer"><Icon name="back" /></button>
        <h1>À réserver</h1>
      </header>
      {err && <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>}
      {section('À faire maintenant', open, 'open')}
      {section('Ouvre bientôt', soon, 'soon')}
      {!open.length && !soon.length && <div className="empty"><p>Rien à réserver pour l’instant.</p></div>}
      {section('Réservé', booked, 'booked')}
      <p className="sub" style={{ margin: 0, fontSize: 14 }}>Pour ajouter une ligne, touche une activité du programme et choisis « À réserver ».</p>
    </div>
  );
}
