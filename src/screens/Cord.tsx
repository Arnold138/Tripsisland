import { useRef, useState } from 'react';
import { CLICK, clicks, stretch } from '../lib/cord';
import { setDark, useDark } from '../lib/theme';

/** Cordon de lampe : on tire, on lâche, toute l'app passe du jour à la nuit. Un simple appui marche aussi. */
export default function Cord() {
  const dark = useDark();
  const [pull, setPull] = useState(0);
  const [held, setHeld] = useState(false);
  const start = useRef<number | null>(null);
  const moved = useRef(false);
  const knob = useRef<HTMLElement>(null);

  const flip = () => {
    const r = knob.current!.getBoundingClientRect();
    setDark(!dark, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
  };
  const release = (ok: boolean) => {
    if (start.current === null) return;
    start.current = null;
    setHeld(false); setPull(0);
    setTimeout(() => { moved.current = false; }, 60); // la souris envoie encore un clic, pas le doigt
    if (ok && clicks(pull)) flip();
  };

  return (
    <button type="button" className={'cord' + (held ? '' : ' back')} role="switch" aria-checked={dark} aria-label="Mode sombre" style={{ ['--pull' as string]: `${pull}px` }}
      onClick={() => {
        if (moved.current) return; // fin d'un tirage, déjà traité
        setHeld(true); setPull(CLICK); setTimeout(() => { setHeld(false); setPull(0); flip(); }, 110);
      }}>
      <span aria-hidden="true" />
      <i ref={knob} aria-hidden="true"
        onPointerDown={(e) => { start.current = e.clientY; moved.current = false; e.currentTarget.setPointerCapture(e.pointerId); setHeld(true); }}
        onPointerMove={(e) => { if (start.current === null) return; const dy = e.clientY - start.current; if (Math.abs(dy) > 4) moved.current = true; setPull(stretch(dy)); }}
        onPointerUp={() => release(true)} onPointerCancel={() => release(false)} />
    </button>
  );
}
