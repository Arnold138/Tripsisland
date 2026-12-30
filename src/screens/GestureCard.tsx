import { useEffect, useMemo, useRef, useState } from 'react';
import { GESTURES, gestureAt, type Gesture, type Place } from '../lib/gesture';
import { minutesNow } from '../lib/now';
import GestureArt from './GestureArt';
import Icon from './Icon';
import { useNow } from './NowHero';
import type { TripData } from './Trip';

/** Les gestes en grand, un par écran. */
function Steps({ g, onClose }: { g: Gesture; onClose: () => void }) {
  const [i, setI] = useState(0);
  const box = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  const s = g.steps[i], last = i === g.steps.length - 1;
  return (
    <section ref={box} tabIndex={-1} className="gesture" role="dialog" aria-modal="true" aria-label={g.title}>
      <div className="gesture-bars" aria-hidden="true">{g.steps.map((x, n) => <i key={x.art} className={n <= i ? 'on' : ''} />)}</div>
      <header>
        <button className="icon-btn" onClick={() => setI(i - 1)} disabled={i === 0} aria-label="Geste précédent"><Icon name="back" /></button>
        <p>{g.where}</p>
        <button className="icon-btn" onClick={onClose} aria-label="Fermer"><Icon name="close" /></button>
      </header>
      <div className="gesture-pic"><GestureArt key={s.art} art={s.art} live /></div>
      <div className="gesture-say" aria-live="polite">
        <h2>{s.title}</h2>
        <p>{s.text}</p>
      </div>
      <button className="btn" onClick={() => (last ? onClose() : setI(i + 1))}>{last ? 'Compris' : 'Suivant'}</button>
    </section>
  );
}

/** Pendant le voyage : le geste à connaître là où vous êtes, d'après l'étape en cours. Sinon, rien. */
export default function GestureCard({ d, today }: { d: TripData; today: string }) {
  const now = useNow();
  const [open, setOpen] = useState<Place | null>(null); // à part de la carte : les écrans restent ouverts si l'étape se termine
  const dayActs = useMemo(() => d.acts.filter((a) => a.day === today), [d.acts, today]);
  const place = gestureAt(dayActs, minutesNow(now));
  const g = place && GESTURES[place];
  return (
    <>
      {g && (
        <article className="bite">
          <div className="bite-top">
            <div>
              <p className="bite-k">Le bon geste</p>
              <h2>{g.title}</h2>
              <p className="bite-w">{g.hook}</p>
            </div>
            <span className="bite-pic gesture-mini"><GestureArt art={g.art} /></span>
          </div>
          <div className="row"><button className="pill" onClick={() => setOpen(place)}>Voir les gestes</button></div>
        </article>
      )}
      {open && <Steps g={GESTURES[open]} onClose={() => setOpen(null)} />}
    </>
  );
}
