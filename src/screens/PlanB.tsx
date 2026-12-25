import { useMemo, useRef, useState } from 'react';
import { supabase, type Activity } from '../lib/supabase';
import { dirLink, fmtMin, mapsLink } from '../lib/logic';
import { hhmm, isLogistics, minutesNow, needsBooking, planB, type Option, type Point } from '../lib/now';
import { useOffline } from '../lib/offline';
import Icon from './Icon';
import { shortDay, type TripData } from './Trip';

type Props = { d: TripData; today: string; now: Date; from: Point | null; places: string[]; replacing: Activity | null; rain: boolean; onClose: () => void };
type Choice = { title: string; lat: number | null; lon: number | null; address: string | null; time: string };

const AROUND: [string, string][] = [['Cafés', 'café'], ['Bains', 'sento onsen'], ['Musées', 'musée']];

/** « Plan B » : que faire à la place, tout près, s'il pleut ou si on est fatigués. */
export default function PlanB({ d, today, now, from, places, replacing, rain, onClose }: Props) {
  const offline = useOffline();
  const [reasons, setReasons] = useState({ rain, tired: false });
  const [me, setMe] = useState<Point | null>(null);
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [moved, setMoved] = useState(false);
  const [target] = useState(replacing); // le programme change après le choix, pas l'activité remplacée
  const undo = useRef<(() => PromiseLike<{ error: unknown }>)[]>([]);
  const min = minutesNow(now);
  const options = useMemo(
    () => planB({ acts: d.acts, ideas: d.ideas, swipes: d.swipes, today, min, from: me ?? from, places, reasons, replacing: target?.id }),
    [d.acts, d.ideas, d.swipes, today, min, me, from, places, reasons, target]
  );

  const locate = () => {
    if (!navigator.geolocation) { setErr('Position indisponible sur ce téléphone.'); return; }
    setLocating(true); setErr(null);
    navigator.geolocation.getCurrentPosition(
      (p) => { setLocating(false); setMe({ lat: p.coords.latitude, lon: p.coords.longitude }); },
      () => { setLocating(false); setErr('Position refusée ou introuvable. Les trajets partent de votre dernière étape.'); },
      { timeout: 10_000, maximumAge: 120_000 }
    );
  };

  const setDay = (id: string, v: { day: string | null; time: string | null }) => supabase.from('activities').update({ ...v, updated_at: new Date().toISOString() }).eq('id', id);
  const failed = () => setErr('Non enregistré. Vérifie le réseau et réessaie.');

  const pick = async (o: Option) => {
    if (busy || offline) return;
    setBusy(true); setErr(null);
    const time = hhmm(Math.ceil(min / 5) * 5);
    const { act, idea } = o;
    if (act) {
      const { error } = await setDay(act.id, { day: today, time });
      if (error) { setBusy(false); failed(); return; }
      undo.current.push(() => setDay(act.id, { day: act.day, time: act.time }));
      setChoice({ title: act.title, lat: act.lat, lon: act.lon, address: act.address, time });
    } else if (idea) {
      const { data, error } = await supabase.from('activities').insert({
        trip_id: d.trip.id, day: today, time, title: idea.title, notes: idea.why, tag: idea.tag, created_by: d.ctx.me.id,
        station: idea.station, query: (idea.query ?? idea.title) + (idea.city ? ' ' + idea.city : '')
      }).select('id').single();
      if (error || !data) { setBusy(false); failed(); return; }
      undo.current.push(() => supabase.from('activities').delete().eq('id', data.id));
      const m = await supabase.from('ideas').update({ matched: true }).eq('id', idea.id);
      if (!m.error) undo.current.push(() => supabase.from('ideas').update({ matched: false }).eq('id', idea.id));
      setChoice({ title: idea.title, lat: null, lon: null, address: idea.city, time });
    }
    setBusy(false);
    d.reload();
  };
  const postpone = async () => {
    if (!target || busy || offline) return;
    setBusy(true); setErr(null);
    const { error } = await setDay(target.id, { day: null, time: null });
    setBusy(false);
    if (error) { failed(); return; }
    undo.current.push(() => setDay(target.id, { day: target.day, time: target.time }));
    setMoved(true);
    d.reload();
  };
  const cancel = async () => {
    if (busy || offline) return;
    setBusy(true); setErr(null);
    while (undo.current.length) {
      const { error } = await undo.current[undo.current.length - 1]();
      if (error) { setBusy(false); failed(); return; }
      undo.current.pop();
    }
    setBusy(false); setChoice(null); setMoved(false);
    d.reload();
  };

  const source = (o: Option) => {
    if (o.source === 'unplaced') return 'À placer';
    if (o.source === 'idea') return 'Idée à swiper';
    if (o.source === 'liked') return 'Coup de cœur';
    const { day, time } = o.act!;
    return day === today ? `Prévu aujourd’hui${time ? ' à ' + time.slice(0, 5) : ''}` : day! < today ? `Pas fait ${shortDay(day!)}` : `Prévu ${shortDay(day!)}`;
  };
  const canPostpone = target && !isLogistics(target) && !needsBooking(target);

  return (
    <>
      <div className="sheet-back" onClick={onClose} />
      <section className="sheet" role="dialog" aria-label="Plan B">
        {choice ? (
          <>
            <p className="mono" style={{ margin: 0 }}>Plan B choisi</p>
            <h2>{choice.title}</h2>
            <p className="sub" style={{ margin: 0 }}>Ajouté à aujourd’hui, à {choice.time}. {d.partnerName} le voit aussi.</p>
            <a className="btn" href={dirLink(choice, me)} target="_blank" rel="noopener"><Icon name="walk" /> Itinéraire</a>
            {canPostpone && (moved
              ? <p className="sub" role="status" style={{ margin: 0 }}>« {target.title} » est dans « À placer ».</p>
              : <button className="btn ghost sm" disabled={busy || offline} onClick={postpone}>Remettre « {target.title} » à plus tard</button>)}
            {err && <p className="err" role="alert">{err}</p>}
            <div className="row">
              <button className="btn ghost sm" disabled={busy || offline} onClick={cancel}>Annuler</button>
              <button className="btn ghost sm" onClick={onClose}>Fermer</button>
            </div>
          </>
        ) : (
          <>
            <h2>Plan B</h2>
            <div className="chips" role="group" aria-label="Pourquoi changer de plan">
              <button className="chip" aria-pressed={reasons.rain} onClick={() => setReasons((r) => ({ ...r, rain: !r.rain }))}>Il pleut</button>
              <button className="chip" aria-pressed={reasons.tired} onClick={() => setReasons((r) => ({ ...r, tired: !r.tired }))}>On est fatigués</button>
              <button className="chip" aria-pressed={!!me} disabled={locating} onClick={() => (me ? setMe(null) : locate())}><Icon name="pin" size={16} />{locating ? 'Recherche…' : 'Autour de moi'}</button>
            </div>
            {err && <p className="err" role="alert">{err}</p>}
            {options.map((o) => (
              <article key={o.key} className="planb">
                <span className="planb-top"><span className="planb-src" data-src={o.source}>{source(o)}</span><span>{o.minutes != null ? `≈ ${fmtMin(o.minutes)}` : o.idea?.city ?? ''}</span></span>
                <b>{o.title}</b>
                {o.note && <span className="m clamp">{o.note}</span>}
                {reasons.rain && o.setting === 'unknown' && <span className="m">Peut-être en extérieur, à vérifier.</span>}
                <span className="row">
                  <a className="pill" href={mapsLink(o.act ?? { title: o.title, address: o.idea?.city })} target="_blank" rel="noopener">Voir les horaires</a>
                  <button className="pill dark" disabled={busy || offline} onClick={() => pick(o)}>On y va</button>
                </span>
              </article>
            ))}
            {options.length === 0 && <div className="empty"><p>Rien dans vos idées ne convient à cette heure-ci. Regardez autour de vous :</p></div>}
            <div className="row" role="group" aria-label="Chercher autour de vous dans Google Maps">
              {AROUND.map(([label, q]) => <a key={q} className="pill" href={mapsLink({ title: q })} target="_blank" rel="noopener">{label}</a>)}
            </div>
            <p className="mono" style={{ margin: 0, textTransform: 'none' }}>Trajets estimés. Horaires à vérifier avant de partir.</p>
            <button className="btn ghost sm" onClick={onClose}>Fermer</button>
          </>
        )}
      </section>
    </>
  );
}
