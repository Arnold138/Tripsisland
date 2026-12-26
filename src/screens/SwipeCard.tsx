import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { swipeAxis, swipeProgress, swipeVote, type Vote } from '../lib/swipe';

const FLY_MS = 280;
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Carte Match qui suit le doigt, penche, puis s'envole.
 * `fly` lance le même envol depuis les boutons ; `onVote` arrive une fois la carte sortie.
 */
export default function SwipeCard({ front, disabled, fly, onFly, onVote, children }: {
  front: boolean; disabled: boolean; fly: Vote | null; onFly: (v: Vote) => void; onVote: (v: Vote) => void; children: ReactNode;
}) {
  const el = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; dx: number; axis: 'x' | 'y' | null; trail: { x: number; t: number }[] } | null>(null);
  const vote = useRef(onVote);
  vote.current = onVote;

  // Écrit directement dans la page : aucun rendu React pendant le geste.
  const paint = (dx: number, moving: boolean) => {
    const c = el.current;
    if (!c) return;
    const p = swipeProgress(dx, c.offsetWidth);
    c.style.transition = moving ? 'none' : '';
    c.style.transform = dx ? `translate3d(${dx}px, ${Math.abs(dx) * 0.05}px, 0) rotate(${Math.max(-14, Math.min(14, dx * 0.05))}deg)` : '';
    c.style.setProperty('--oui', String(dx > 0 ? p : 0));
    c.style.setProperty('--non', String(dx < 0 ? p : 0));
    c.parentElement?.style.setProperty('--p', String(p));
  };

  useEffect(() => {
    if (!front || !fly) return;
    drag.current = null;
    const c = el.current!;
    if (!calm()) paint((fly === 'yes' ? 1 : -1) * (window.innerWidth / 2 + c.offsetWidth), false);
    const t = setTimeout(() => vote.current(fly), calm() ? 0 : FLY_MS);
    return () => clearTimeout(t);
  }, [front, fly]);
  // Nouvelle carte devant : elle part du repos.
  useEffect(() => { if (front) paint(0, false); }, [front]);

  const down = (e: PointerEvent) => {
    if (!front || disabled || fly || drag.current || !e.isPrimary || e.button) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, axis: null, trail: [{ x: e.clientX, t: e.timeStamp }] };
  };
  const move = (e: PointerEvent) => {
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    if (!g.axis) {
      g.axis = swipeAxis(dx, e.clientY - g.y);
      if (g.axis === 'y') { drag.current = null; return; }
      if (!g.axis) return;
      el.current?.setPointerCapture(e.pointerId);
    }
    g.dx = dx;
    g.trail = [...g.trail.filter((q) => e.timeStamp - q.t < 90), { x: e.clientX, t: e.timeStamp }];
    paint(dx, true);
  };
  const up = (e: PointerEvent, cancelled = false) => {
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    drag.current = null;
    if (!g.axis) return;
    const from = g.trail.find((q) => e.timeStamp - q.t < 90);
    const speed = from && e.timeStamp > from.t ? (e.clientX - from.x) / (e.timeStamp - from.t) : 0;
    const v = cancelled || disabled ? null : swipeVote(g.dx, speed, el.current?.offsetWidth ?? 320);
    if (v) onFly(v); else paint(0, false);
  };

  return (
    <div ref={el} className={'swipe-card' + (front ? ' front' : '')} aria-hidden={!front || undefined}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={(e) => up(e, true)}>
      {children}
      {front && <><span className="swipe-mark oui" aria-hidden="true">Oui</span><span className="swipe-mark non" aria-hidden="true">Non</span></>}
    </div>
  );
}
