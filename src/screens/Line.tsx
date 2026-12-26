import { useEffect, useMemo, useRef, useState } from 'react';
import { linePath, ROW, stations, stationXY, TOP, trainAt, type Station } from '../lib/line';
import { daysUntil } from '../lib/logic';
import { useToday } from '../lib/offline';
import Icon from './Icon';
import { shortDay, type TripData } from './Trip';

const nDays = (n: number) => `${n} jour${n > 1 ? 's' : ''}`;

/** Où en est le voyage, en une phrase de quai. */
function notice(list: Station[], today: string, start: string | null, past: boolean): string {
  const until = start ? daysUntil(start) : null;
  if (past) return `Terminus : ${list[list.length - 1].city}`;
  if (until != null && until > 0) return `Départ dans ${nDays(until)}`;
  const next = list.find((s) => s.first > today);
  return next ? `Prochain arrêt : ${next.city}` : `Terminus : ${list[list.length - 1].city}`;
}

/** La ligne du voyage, dans Maintenant : aperçu, puis plan complet. */
export default function LineButton({ d, past }: { d: TripData; past: boolean }) {
  const today = useToday();
  const [open, setOpen] = useState(d.asked.current?.name === 'line');
  useEffect(() => { if (d.asked.current?.name === 'line') d.asked.current = undefined; }, [d.asked]);
  const list = useMemo(() => stations(d.days, d.plans), [d.days, d.plans]);
  if (list.length < 2) return null;
  const at = past ? list.length - 1 : trainAt(list, today);
  const said = notice(list, today, d.trip.start_date, past);
  return (
    <>
      <button className="line-bar" onClick={() => setOpen(true)}>
        <b>La ligne du voyage</b><small>{said}</small>
        <span className="line-mini" aria-hidden="true" style={{ ['--at' as string]: at / (list.length - 1) }}>
          {list.map((s, i) => <i key={s.first} className={i <= at ? 'on' : ''} />)}<em />
        </span>
      </button>
      {open && <Line d={d} list={list} at={at} said={said} today={today} onClose={() => setOpen(false)} />}
    </>
  );
}

function Line({ d, list, at, said, today, onClose }: { d: TripData; list: Station[]; at: number; said: string; today: string; onClose: () => void }) {
  const n = list.length;
  const track = useRef<SVGPathElement>(null);
  const [pos, setPos] = useState(0);
  const [run, setRun] = useState(1);
  const [rolling, setRolling] = useState(false);
  const path = useMemo(() => linePath(n), [n]);

  // À l'ouverture et sur demande, le train parcourt toute la ligne puis revient à sa vraie place.
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setPos(at); return; }
    const trip = 420 * (n - 1), back = 700;
    let raf = 0, t0 = 0;
    setRolling(true);
    const step = (t: number) => {
      t0 ||= t;
      const a = t - t0;
      const ease = (x: number) => (x < .5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2);
      if (a < trip) setPos(ease(a / trip) * (n - 1));
      else if (a < trip + 500) setPos(n - 1);
      else if (a < trip + 500 + back) setPos(n - 1 + (at - n + 1) * ease((a - trip - 500) / back));
      else { setPos(at); setRolling(false); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [run, at, n]);

  const [train, setTrain] = useState({ x: stationXY(0).x, y: TOP, a: 90 });
  useEffect(() => {
    const p = track.current; if (!p) return;
    const len = p.getTotalLength(), l = (pos / (n - 1)) * len;
    const c = p.getPointAtLength(l), a = p.getPointAtLength(Math.max(0, l - 3)), b = p.getPointAtLength(Math.min(len, l + 3));
    setTrain({ x: c.x, y: c.y, a: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI });
  }, [pos, n]);

  const here = Math.round(pos), h = TOP * 2 + ROW * (n - 1);
  const live = !rolling && list[0].first <= today && today <= list[n - 1].last ? Math.floor(at) : -1;
  return (
    <div className="search-screen book-screen line-screen" role="dialog" aria-modal="true" aria-label="La ligne du voyage">
      <header className="trip-head">
        <button className="icon-btn" onClick={onClose} aria-label="Fermer la ligne du voyage"><Icon name="back" /></button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1>{rolling ? list[here].city : said}</h1>
          <p className="mono" style={{ margin: 0 }}>{rolling ? shortDay(list[here].first) : `${nDays(d.days.length)} · ${n} arrêts`}</p>
        </div>
        <button className="icon-btn" disabled={rolling} onClick={() => setRun(run + 1)} aria-label="Refaire le trajet"><Icon name="play" /></button>
      </header>
      <div className="line-map" style={{ height: h }}>
        <svg width="350" height={h} aria-hidden="true">
          <path ref={track} d={path} className="line-track" />
          <path d={path} className="line-done" pathLength={1} style={{ strokeDashoffset: 1 - pos / (n - 1) }} />
          {list.map((s, i) => { const p = stationXY(i); return <circle key={s.first} cx={p.x} cy={p.y} r="10" className={'line-stop' + (i <= pos + .001 ? ' on' : '')} />; })}
          <g className="line-train" transform={`translate(${train.x} ${train.y}) rotate(${train.a})`}>
            <rect x="-30" y="-15" width="60" height="30" rx="11" /><rect x="-20" y="-6" width="12" height="12" rx="3" /><rect x="-4" y="-6" width="12" height="12" rx="3" /><circle cx="20" r="4.5" />
          </g>
        </svg>
        {list.map((s, i) => {
          const p = stationXY(i);
          return (
            <button key={s.first} className="line-label" aria-current={i === live ? 'step' : undefined} style={{ left: p.x + 20, top: p.y - 24 }} onClick={() => { onClose(); d.go('days', s.first); }}>
              <b>{s.city}</b><small>{shortDay(s.first)} · {nDays(s.days)}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
