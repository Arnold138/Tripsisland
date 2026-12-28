import { useRef, useState } from 'react';
import { CLICK, clicks, stretch } from '../lib/pull';
import { PLANE } from '../lib/plane';

/** Avion de ligne sur un élastique : on tire, on lâche, il s'envole vers le voyage. Un simple appui marche aussi. */
export default function Sling({ onLaunch }: { onLaunch: () => void }) {
  const [pull, setPull] = useState(0);
  const [held, setHeld] = useState(false);
  const [gone, setGone] = useState(false);
  const start = useRef<number | null>(null);
  const moved = useRef(false);

  const launch = () => { setGone(true); onLaunch(); setTimeout(() => setGone(false), 2400); };
  const release = (ok: boolean) => {
    if (start.current === null) return;
    start.current = null; setHeld(false); setPull(0);
    setTimeout(() => { moved.current = false; }, 60); // la souris envoie encore un clic, pas le doigt
    if (ok && clicks(pull)) launch();
  };

  return (
    <button type="button" className={'sling' + (held ? '' : ' back') + (gone ? ' gone' : '')} aria-label="Faire voler l’avion vers ce voyage" style={{ ['--pull' as string]: `${pull}px` }}
      onClick={() => {
        if (moved.current || gone) return; // fin d'un tirage, déjà traité
        setHeld(true); setPull(CLICK); setTimeout(() => { setHeld(false); setPull(0); launch(); }, 130);
      }}
      onPointerDown={(e) => { if (gone) return; start.current = e.clientY; moved.current = false; e.currentTarget.setPointerCapture(e.pointerId); setHeld(true); }}
      onPointerMove={(e) => { if (start.current === null) return; const dy = e.clientY - start.current; if (Math.abs(dy) > 4) moved.current = true; setPull(stretch(dy)); }}
      onPointerUp={() => release(true)} onPointerCancel={() => release(false)}>
      <svg className="band" viewBox="0 0 64 150" width="64" height="150" aria-hidden="true"><path d={`M8 8L32 ${26 + pull}L56 8`} /><circle cx="8" cy="8" r="3" /><circle cx="56" cy="8" r="3" /></svg>
      <svg className="jet" viewBox="-32 -34 64 68" width="48" height="51" aria-hidden="true">{PLANE.map((p) => <path key={p.d} d={p.d} fill={p.fill} />)}</svg>
    </button>
  );
}
