import { useState, type ReactNode } from 'react';
import { supabase, type Activity } from '../lib/supabase';
import { bookingState, cleanUrl, fmtOpening } from '../lib/booking';
import { byTime, dirLink, estimateLeg, fmtKm, fmtMin, paragraphs, sourceName } from '../lib/logic';
import { useOffline, useToday } from '../lib/offline';
import { CrowdDetail, fetchCrowd, type CrowdInfo } from './Crowd';
import Icon from './Icon';
import Sheet from './Sheet';
import { TicketButton } from './Tickets';
import { longDay, type TripData } from './Trip';

/** Adresse courte : sans « Japon », sans code postal. */
export const shortAddr = (s: string) => s.replace(/^Japon,\s*/, '').replace(/,?\s*Japon$/, '').replace(/〒?\s*\d{3}-\d{4}\s*/, '').trim();
export const has = (a: Activity): a is Activity & { lat: number; lon: number } => a.lat != null && a.lon != null;
export const MODE = { walking: ['walk', 'à pied'], transit: ['metro', 'en métro / train'], train: ['train', 'en train rapide'] } as const;

/** Étape d'avant, le même jour. */
export function stepBefore(a: Activity, acts: Activity[]): Activity | null {
  if (!a.day) return null;
  const list = byTime(acts.filter((x) => x.day === a.day));
  return list[list.findIndex((x) => x.id === a.id) - 1] ?? null;
}

/** Itinéraire : le jour même, on part d'où l'on est ; sinon, de l'étape d'avant. */
export function GoButton({ a, d }: { a: Activity; d: TripData }) {
  const today = useToday();
  const from = a.day === today ? null : stepBefore(a, d.acts);
  return <a className="btn go" href={dirLink(a, from && has(from) ? from : null)} target="_blank" rel="noopener"><Icon name="walk" /> Y aller</a>;
}
export function DoneButton({ a, d }: { a: Activity; d: TripData }) {
  const offline = useOffline();
  return <button className="btn ghost fait" disabled={offline} aria-pressed={a.done} aria-label={a.done ? `Remettre « ${a.title} » à faire` : `C’est fait : ${a.title}`} onClick={() => d.toggleDone(a)}><Icon name={a.done ? 'undo' : 'check'} /> {a.done ? 'À refaire' : 'Fait'}</button>;
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return <section className="block"><h3>{title}</h3>{children}</section>;
}

/** Fiche de lecture : tout ce qu'on sait d'une activité, dans un ordre qui ne change jamais. */
export default function ActivityDetails({ a, d, onClose }: { a: Activity; d: TripData; onClose: () => void }) {
  const offline = useOffline();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const crowd = (a.crowd ?? null) as CrowdInfo | null;
  const booking = bookingState(a);
  const url = cleanUrl(a.booking_url ?? '');
  const from = stepBefore(a, d.acts);
  const leg = from && has(from) && has(a) ? estimateLeg(from, a) : null;
  const estimate = async () => {
    setBusy(true); setErr(null);
    const r = await fetchCrowd({ name: a.title, address: a.address, date: a.day, activityId: a.id });
    setBusy(false);
    if (r.error) setErr(r.error); else d.reload();
  };
  const place = async (day: string) => {
    setBusy(true); setErr(null);
    const { error } = await supabase.from('activities').update({ day }).eq('id', a.id);
    setBusy(false);
    if (error) { setErr('Enregistrement impossible, réessaie.'); return; }
    d.reload(); onClose();
  };
  const meta = [a.day ? longDay(a.day) : 'Pas encore de jour', a.time?.slice(0, 5), a.tag && a.tag[0] + a.tag.slice(1).toLocaleLowerCase('fr')].filter(Boolean).join(' · ');

  return (
    <Sheet title={a.title} kicker={meta} onClose={onClose}>
      {a.day && <div className="step-acts"><GoButton a={a} d={d} /><DoneButton a={a} d={d} /></div>}
      <TicketButton a={a} tickets={d.tickets.filter((t) => t.activity_id === a.id)} />
      {err && <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>}

      {!a.day && d.days.length > 0 && (
        <Block title="Quel jour ?">
          <div className="day-grid" role="group" aria-label={`Placer ${a.title} dans un jour`}>
            {d.days.map((x) => (
              <button key={x} disabled={offline || busy} onClick={() => place(x)} aria-label={`${longDay(x)}${d.plans[x]?.city ? ', ' + d.plans[x].city : ''}`}>
                <b>{new Date(x + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }).replace('.', '')}</b><small>{d.plans[x]?.city ?? 'Libre'}</small>
              </button>
            ))}
          </div>
        </Block>
      )}
      {!a.done && booking === 'todo' && (
        <Block title="À réserver">
          {a.booking_opens_at && new Date(a.booking_opens_at) > new Date() && <p>Ventes le {fmtOpening(a.booking_opens_at)}</p>}
          {url ? <a className="btn ghost sm" href={url} target="_blank" rel="noopener noreferrer">Réserver ›</a> : !a.notes && <p>Ajoute le lien de réservation avec « Modifier ».</p>}
        </Block>
      )}
      {a.notes && <Block title={booking === 'booked' ? 'Réservé' : 'À savoir'}><p>{a.notes}</p></Block>}
      {booking === 'booked' && !a.notes && <Block title="Réservé"><p>C’est réglé.</p></Block>}
      {(a.station || a.address) && (
        <Block title="Où">
          {a.station && <p>Station la plus proche : <b>{a.station}</b></p>}
          {a.address && <p>{shortAddr(a.address)}</p>}
        </Block>
      )}
      {from && (
        <Block title="Pour venir">
          <p>{leg ? <>≈ {fmtMin(leg.minutes)} {MODE[leg.mode][1]}, {fmtKm(leg.km)} depuis « {from.title} »</> : 'Trajet inconnu : le lieu est à préciser.'}</p>
        </Block>
      )}
      {a.why?.trim() && <Block title="Pourquoi ce choix">{paragraphs(a.why).map((p, i) => <p key={i}>{p}</p>)}</Block>}
      {(crowd || !offline) && (
        <Block title={crowd?.when ? `Affluence, ${crowd.when}` : 'Affluence'}>
          {crowd ? <CrowdDetail crowd={crowd} /> : <p>Pas encore estimée.</p>}
          {!offline && <button className="btn ghost sm" onClick={estimate} disabled={busy}>{busy ? 'Estimation…' : crowd ? 'Réestimer' : 'Estimer l’affluence'}</button>}
        </Block>
      )}
      {(a.source_url || (a.created_by && a.created_by !== d.ctx.me.id)) && (
        <Block title="D’où ça vient">
          {a.created_by && a.created_by !== d.ctx.me.id && <p>Ajouté par {d.partnerName}</p>}
          {a.source_url && <a className="source-link" href={a.source_url} target="_blank" rel="noopener noreferrer">Vu sur {sourceName(a.source_url) ?? 'le web'} ›</a>}
        </Block>
      )}
      <button className="btn ghost sm" disabled={offline} onClick={() => d.edit(a)}><Icon name="edit" size={18} /> Modifier</button>
    </Sheet>
  );
}
