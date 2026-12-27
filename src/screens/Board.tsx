import { useCallback, useEffect, useState } from 'react';
import { flapAt, flaps, lastTick, TICK_MS } from '../lib/board';

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let lastPlay = 0; // changer d'onglet ne relance pas les volets à chaque fois

function Flap({ now, before }: { now: string; before: string }) {
  return <i>{now}{before !== now && <b key={now + before}>{before}</b>}</i>;
}

/** Compte à rebours en panneau d'aéroport à volets. Toucher le panneau relance l'animation. */
export default function Board({ days, rows }: { days: number; rows: [string, string][] }) {
  const cells = [flaps(String(days), 1), ...rows.map(([, v]) => flaps(v))];
  const end = lastTick(cells);
  const [tick, setTick] = useState(() => (calm() || Date.now() - lastPlay < 60_000 ? Infinity : 0));
  const play = useCallback(() => { if (!calm()) { lastPlay = Date.now(); setTick(0); } }, []);

  useEffect(() => {
    if (tick === Infinity) return;
    lastPlay = Date.now();
    const t = setTimeout(() => setTick((n) => (n >= end ? Infinity : n + 1)), TICK_MS);
    return () => clearTimeout(t);
  }, [tick, end]);
  useEffect(() => { // retour dans l'app
    const back = () => { if (document.visibilityState === 'visible' && Date.now() - lastPlay > 60_000) play(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [play]);

  const line = (row: number) => cells[row].map((c, i) => <Flap key={i} now={flapAt(c, row, i, tick)} before={flapAt(c, row, i, tick - 1)} />);
  return (
    <button className="hero board" onClick={play}
      aria-label={`Départ dans ${days} jour${days > 1 ? 's' : ''}. ${rows.map(([k, v]) => `${k} : ${v}`).join('. ')}`}>
      <span className="mono" aria-hidden="true">Départ dans</span>
      <span className="board-days" aria-hidden="true"><span className="flaps big">{line(0)}</span>jour{days > 1 ? 's' : ''}</span>
      {rows.map(([k], n) => (
        <span key={k} className="board-row" aria-hidden="true"><span className="mono">{k}</span><span className={'flaps' + (cells[n + 1].length > 11 ? ' tight' : '')}>{line(n + 1)}</span></span>
      ))}
    </button>
  );
}
