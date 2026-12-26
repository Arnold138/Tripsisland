import { useEffect, useRef, useState } from 'react';
import type { Activity } from '../../lib/supabase';
import CaptureCard from '../Captures';
import { bookingGroups } from '../../lib/booking';
import { openStep, rowSignal } from '../../lib/days';
import { byTime, dirLink, estimateLeg, fmtMin, groupByCity, paragraphs } from '../../lib/logic';
import { minutesNow } from '../../lib/now';
import { useOffline, useToday } from '../../lib/offline';
import { DoneButton, GoButton, MODE, has } from '../ActivityDetails';
import Icon from '../Icon';
import { useNow } from '../NowHero';
import Sheet from '../Sheet';
import { TicketButton } from '../Tickets';
import { longDay, shortDay, type TripData } from '../Trip';

const short = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
const num = (d: string) => new Date(d + 'T12:00:00').getDate();
const ticketsOf = (a: Activity, d: TripData) => d.tickets.filter((t) => t.activity_id === a.id);

function SignalLine({ a, d }: { a: Activity; d: TripData }) {
  const s = rowSignal(a, ticketsOf(a, d).length);
  return s && <span className={'signal ' + s.tone}>{s.tone === 'ok' && <Icon name="check" size={15} />}{s.text}</span>;
}

/** L'étape du moment, en grand : l'heure, le lieu, une phrase, deux boutons. Tout le reste est derrière « Tout savoir ». */
export function StepCard({ a, d, label }: { a: Activity; d: TripData; label?: string }) {
  const text = a.notes ?? a.why;
  return (
    <article className={'step' + (a.done ? ' done' : '')}>
      <p className="step-k">{label && <i />}<time>{a.time?.slice(0, 5) ?? 'Libre'}</time>{label && <span>{label}</span>}</p>
      <h3>{a.title}</h3>
      {text && <p className="step-text">{text}</p>}
      <SignalLine a={a} d={d} />
      <div className="step-acts"><GoButton a={a} d={d} /><DoneButton a={a} d={d} /></div>
      <TicketButton a={a} tickets={ticketsOf(a, d)} />
      <button className="step-more" onClick={() => d.show(a)} aria-label={`Tout savoir : ${a.title}`}>Tout savoir <Icon name="next" size={16} /></button>
    </article>
  );
}

/** Une étape sur une ligne : l'heure, le nom, et un seul signal s'il compte. */
function StepRow({ a, d }: { a: Activity; d: TripData }) {
  return (
    <button className={'step-row' + (a.done ? ' done' : '')} onClick={() => d.show(a)}>
      <time>{a.day ? a.time?.slice(0, 5) ?? 'Libre' : <Icon name="pin" />}</time>
      <span><b>{a.title}</b><SignalLine a={a} d={d} /></span>
      {a.day ? <Icon name={a.done ? 'check' : 'next'} size={18} /> : <em>Placer</em>}
    </button>
  );
}

/** Trajet estimé entre deux étapes ; le toucher ouvre Google Maps. */
function LegRow({ a, b }: { a: Activity; b: Activity }) {
  if (!has(a) || !has(b)) return <div className="gap" />;
  const l = estimateLeg(a, b);
  const [ic, label] = MODE[l.mode];
  return (
    <a className="hop" href={dirLink(b, a, l.mode)} target="_blank" rel="noopener" aria-label={`Trajet estimé ${fmtMin(l.minutes)} ${label}, ouvrir l'itinéraire`}>
      <i /><Icon name={ic} size={17} /><span>≈ {fmtMin(l.minutes)} {label}</span>
    </a>
  );
}

/** Le jour en une colonne ; `open` est l'étape montrée en grand. */
export function DayList({ list, d, open }: { list: Activity[]; d: TripData; open: { a: Activity; label: string } | null }) {
  return (
    <div className="day-list">
      {list.map((a, i) => (
        <div key={a.id}>
          {i > 0 && <LegRow a={list[i - 1]} b={a} />}
          {open?.a.id === a.id ? <StepCard a={a} d={d} label={open.label} /> : <StepRow a={a} d={d} />}
        </div>
      ))}
    </div>
  );
}

/** Le jour et le voyage expliqués, à un seul endroit. */
function DaySheet({ kicker, title, parts, onClose }: { kicker: string; title: string; parts: [string, string | null | undefined][]; onClose: () => void }) {
  return (
    <Sheet title={title} kicker={kicker} onClose={onClose}>
      {parts.map(([t, text]) => text?.trim() && (
        <section key={t} className="block"><h3>{t}</h3>{paragraphs(text).map((p, i) => <p key={i}>{p}</p>)}</section>
      ))}
    </Sheet>
  );
}

export default function DaysTab({ d, day, setDay }: { d: TripData; day: string | null; setDay: (x: string | null) => void }) {
  const { acts, captures, days, plans, trip } = d;
  const offline = useOffline();
  const today = useToday();
  const now = useNow();
  const strip = useRef<HTMLDivElement>(null);
  const [about, setAbout] = useState<'day' | 'trip' | null>(null);
  const plan = day ? plans[day] : undefined;
  const unplaced = acts.filter((a) => !a.day);
  const waiting = unplaced.length + captures.length;
  const list = byTime(day === null ? unplaced : acts.filter((a) => a.day === day));
  const count = (x: string) => acts.filter((a) => a.day === x).length;
  const groups = day === null ? groupByCity(list, days.map((x) => plans[x]?.city)) : [];
  const idx = day ? days.indexOf(day) : -1;
  const total = list.reduce((n, a, i) => { const p = list[i - 1]; return i && has(a) && has(p) ? n + estimateLeg(p, a).minutes : n; }, 0);
  const groupsToBook = bookingGroups(acts);
  const toBook = groupsToBook.open.length + groupsToBook.soon.length;
  const facts = [plan?.city, list.length ? `${list.length} étape${list.length > 1 ? 's' : ''}` : 'rien de prévu', total > 0 && `≈ ${fmtMin(total)} de trajet`].filter(Boolean).join(' · ');

  // Le jour choisi reste visible dans la rangée.
  useEffect(() => {
    const box = strip.current, el = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && el) box.scrollLeft = el.offsetLeft - box.offsetLeft - (box.clientWidth - el.clientWidth) / 2;
  }, [day, days.length]);

  const step = (x: string | undefined, way: 'back' | 'next') => (x
    ? <button className={way} onClick={() => { setDay(x); window.scrollTo({ top: 0 }); }} aria-label={`${way === 'back' ? 'Jour précédent' : 'Jour suivant'} : ${longDay(x)}`}><Icon name={way} size={18} /><span>{shortDay(x)}</span></button>
    : <span />);

  return (
    <section className="tab-body" aria-label="Programme jour par jour">
      <div className="days" role="group" aria-label="Jours" ref={strip}>
        <button className={'day todo' + (waiting ? ' has' : '')} aria-pressed={day === null} onClick={() => setDay(null)} aria-label={`À placer : ${unplaced.length} activités sans jour${captures.length ? `, ${captures.length} posts à valider` : ''}`}>
          <small>À placer</small><b>{waiting}</b>
        </button>
        {days.map((x, i) => (
          <button key={x} className={'day' + (x === today ? ' now' : '')} aria-pressed={day === x} onClick={() => setDay(x)} aria-label={`Jour ${i + 1}, ${longDay(x)}, ${count(x)} activités${plans[x]?.city ? ', ' + plans[x].city : ''}`}>
            <small>{short(x)}</small><b>{num(x)}</b>
            {plans[x]?.city && <em className="day-city">{plans[x].city}</em>}
          </button>
        ))}
      </div>

      <div className="day-top">
        {day ? (
          <button onClick={() => setAbout('day')} aria-label={`${longDay(day)}, ${facts}. Pourquoi ce jour`}>
            <h2>{longDay(day)}</h2><p>{facts}<Icon name="info" size={16} /></p>
          </button>
        ) : (
          <div><h2>À placer</h2><p>Touche un lieu pour lui choisir un jour.</p></div>
        )}
        {day && list.length > 0 && <button className="icon-btn" onClick={() => d.go('map', day)} aria-label="Voir ce jour sur la carte"><Icon name="map" /></button>}
      </div>

      {day === null && captures.length > 0 && (
        <section className="city-group" aria-label="À valider">
          <div className="city-head"><h3>À valider</h3></div>
          {captures.map((c) => <CaptureCard key={c.id} capture={c} onChange={d.reload} />)}
        </section>
      )}
      {groups.map((g) => (
        <section key={g.city} className="city-group" aria-label={g.city}>
          <div className="city-head"><h3>{g.city}</h3></div>
          {g.items.map((a) => <StepRow key={a.id} a={a} d={d} />)}
        </section>
      ))}
      {day !== null && <DayList list={list} d={d} open={openStep(list, day, today, minutesNow(now))} />}
      {list.length === 0 && (day !== null || captures.length === 0) && (
        <div className="empty">
          <p>{day ? 'Rien de prévu ce jour-là.' : 'Les idées gardées sans jour arrivent ici. Colle un lien ou une capture depuis la loupe pour en ajouter.'}</p>
          {day && <button className="link-btn" onClick={() => d.go('match')}>Choisir dans vos idées ›</button>}
        </div>
      )}
      <button className="btn ghost add" disabled={offline} onClick={() => d.edit('new', day)}><Icon name="plus" /> Ajouter une étape</button>
      {day && <div className="day-steps">{step(days[idx - 1], 'back')}{step(days[idx + 1], 'next')}</div>}

      {((trip.status !== 'past' && (toBook > 0 || groupsToBook.booked.length > 0)) || trip.why?.trim()) && (
        <section className="whole" aria-label="Pour tout le voyage">
          <h3>Pour tout le voyage</h3>
          {trip.status !== 'past' && (toBook > 0 || groupsToBook.booked.length > 0) && (
            <button onClick={d.openBookings}><Icon name="ticket" /><span>Réservations</span><em className={toBook ? 'alert' : ''}>{toBook ? `${toBook} à faire` : 'Tout est réglé'}</em><Icon name="next" size={16} /></button>
          )}
          {trip.why?.trim() && <button onClick={() => setAbout('trip')}><Icon name="info" /><span>Pourquoi ce programme</span><Icon name="next" size={16} /></button>}
        </section>
      )}

      {about === 'day' && day && <DaySheet kicker={`Jour ${idx + 1} sur ${days.length}`} title={longDay(day)} parts={[['En bref', facts], ['Départ conseillé', list.find((a) => a.station)?.station], ['Pourquoi ce jour', plan?.why]]} onClose={() => setAbout(null)} />}
      {about === 'trip' && <DaySheet kicker={trip.title} title="Pourquoi ce programme" parts={[['Le plan', trip.why]]} onClose={() => setAbout(null)} />}
    </section>
  );
}
