import { lazy, Suspense, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import type { TripData } from './Trip';

const Story = lazy(() => import('./Story'));

/** Ouvre le récit du voyage sur la carte (chargé seulement à l'ouverture). */
export default function StoryButton({ d, compact }: { d: TripData; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {compact
        ? <button className="chip sm story-chip" onClick={() => setOpen(true)}><Icon name="play" size={14} />Récit</button>
        : <button className="story-open" onClick={() => setOpen(true)}><i><Icon name="play" size={18} /></i><span><b>Raconter le voyage</b><small>Jour par jour, sur la carte</small></span></button>}
      {open && createPortal(<Suspense fallback={<div className="story" />}><Story d={d} onClose={() => setOpen(false)} /></Suspense>, document.body)}
    </>
  );
}
