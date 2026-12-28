import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { AlbumPhoto } from '../lib/album';
import { useOffline } from '../lib/offline';
import Icon from './Icon';

/** Une photo et sa légende (la date sur place). */
export type Shot = AlbumPhoto & { when?: string; short?: string };

/** Prépare les légendes : l'heure affichée est celle du lieu de la photo, pas celle du téléphone. */
export async function withDates(list: AlbumPhoto[], place: { lat: number | null; lon: number | null }): Promise<Shot[]> {
  const { zoneOf } = await import('../lib/zone');
  return list.map((p) => {
    if (!p.taken_at) return p;
    const d = new Date(p.taken_at), timeZone = zoneOf(p, place);
    return { ...p, when: d.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone }), short: d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone }) };
  });
}

const seen = new Set<string>(); // une photo ne se révèle qu'une fois par ouverture de l'app
const TILT = [-2.2, 1.6, 1.1, -1.4, 2.1, -0.8];

function Polaroid({ p, i, onOpen }: { p: Shot; i: number; onOpen: () => void }) {
  const [state, setState] = useState(seen.has(p.id) ? 'seen' : 'blank');
  return (
    <button className={`polaroid ${state}`} style={{ ['--tilt' as string]: `${TILT[i % TILT.length]}deg`, ['--wait' as string]: `${(i % 6) * 0.14}s` }}
      onClick={onOpen} aria-label={`Voir la photo ${i + 1}${p.short ? `, ${p.short}` : ''}`}>
      <span>{p.mini && <img src={p.mini} alt="" loading="lazy" decoding="async" onLoad={() => { if (!seen.has(p.id)) { seen.add(p.id); setState('reveal'); } }} />}</span>
      <small>{p.short ?? 'Sans date'}</small>
    </button>
  );
}

/** Photos en polaroïds : elles sortent blanches puis se révèlent. Au-delà de `first`, un bouton montre la suite. */
export default function Polaroids({ photos, first = Infinity, onRemove }: { photos: Shot[]; first?: number; onRemove?: (p: Shot) => void }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const list = all ? photos : photos.slice(0, first);
  return (
    <>
      <div className="polaroids">{list.map((p, i) => <Polaroid key={p.id} p={p} i={i} onOpen={() => setOpen(i)} />)}</div>
      {list.length < photos.length && <button className="btn ghost sm" onClick={() => setAll(true)}>Voir les {photos.length} photos</button>}
      {open != null && photos.length > 0 && <Viewer photos={photos} start={open} onClose={() => setOpen(null)} onRemove={onRemove} />}
    </>
  );
}

/** Photo en grand ; on passe à la suivante en glissant. */
function Viewer({ photos, start, onClose, onRemove }: { photos: Shot[]; start: number; onClose: () => void; onRemove?: (p: Shot) => void }) {
  const offline = useOffline();
  const strip = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(start);
  const at = Math.min(i, photos.length - 1), p = photos[at];
  const go = (n: number) => strip.current?.scrollTo({ left: n * strip.current.clientWidth, behavior: 'smooth' });
  useLayoutEffect(() => { if (strip.current) strip.current.scrollLeft = start * strip.current.clientWidth; }, [start]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'ArrowRight') go(at + 1);
      if (e.key === 'ArrowLeft') go(at - 1);
    };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  });
  return createPortal(
    <div className="viewer" role="dialog" aria-modal="true" aria-label="Photo">
      <header><span className="mono">{at + 1} / {photos.length}</span><button onClick={onClose} aria-label="Fermer la photo"><Icon name="close" /></button></header>
      <div className="viewer-strip" ref={strip} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {photos.map((x, n) => <div key={x.id}>{Math.abs(n - at) < 3 && x.url && <img src={x.url} alt={x.when ? `Photo du ${x.when}` : 'Photo sans date'} />}</div>)}
      </div>
      <p>{p.when ?? 'Date inconnue'}{p.lat == null && ' · sans lieu'}</p>
      {onRemove && <button className="btn danger sm" disabled={offline} onClick={() => onRemove(p)}>Supprimer</button>}
    </div>, document.body);
}
