import { useEffect, useMemo, useRef, useState } from 'react';
import { drawPoster, H, INKS, posterData, posterFonts, W } from '../lib/poster';
import Icon from './Icon';
import type { TripData } from './Trip';

/** Ouvre l'affiche du voyage. */
export default function PosterButton({ d }: { d: TripData }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="story-open" onClick={() => setOpen(true)}><i><Icon name="photo" size={18} /></i><span><b>L’affiche du voyage</b><small>Votre trajet en image, à partager</small></span></button>
      {open && <Poster d={d} onClose={() => setOpen(false)} />}
    </>
  );
}

function Poster({ d, onClose }: { d: TripData; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [look, setLook] = useState(0);
  const [file, setFile] = useState<File | null>(null); // prête d'avance : l'iPhone refuse le partage si on le fait attendre
  const [msg, setMsg] = useState<string | null>(null);
  const { trip, days, plans, acts } = d;
  const data = useMemo(() => posterData(trip, days, plans, acts), [trip, days, plans, acts]);

  useEffect(() => {
    let live = true;
    setFile(null);
    posterFonts().then(() => {
      const c = canvas.current, g = c?.getContext('2d');
      if (!live || !c || !g) return;
      drawPoster(g, data, INKS[look]);
      c.toBlob((b) => { if (live && b) setFile(new File([b], 'tripisland-affiche.png', { type: 'image/png' })); }, 'image/png');
    });
    return () => { live = false; };
  }, [data, look]);

  const save = (f: File) => {
    const url = URL.createObjectURL(f), a = document.createElement('a');
    a.href = url; a.download = f.name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setMsg('Image enregistrée dans les téléchargements.');
  };
  const share = async () => {
    if (!file) return;
    setMsg(null);
    if (!navigator.canShare?.({ files: [file] })) { save(file); return; }
    try { await navigator.share({ files: [file] }); } catch (e) {
      if ((e as Error).name !== 'AbortError') save(file); // fermé sans partager : rien à dire
    }
  };

  return (
    <div className="search-screen book-screen poster-screen" role="dialog" aria-modal="true" aria-label="Affiche du voyage">
      <header className="trip-head">
        <button className="icon-btn" onClick={onClose} aria-label="Fermer l’affiche"><Icon name="back" /></button>
        <h1 style={{ flex: 1 }}>L’affiche</h1>
        <div className="poster-inks" role="group" aria-label="Couleur de l’affiche">
          {INKS.map((k, i) => <button key={k.name} aria-label={k.name} aria-pressed={i === look} onClick={() => setLook(i)}><i style={{ background: k.bg }} /></button>)}
        </div>
      </header>
      <canvas ref={canvas} width={W} height={H} role="img" aria-label={`Affiche ${data.title} : ${data.path.map((i) => data.stops[i].city).join(', ')}`} />
      {data.stops.length === 0 && <p className="sub" style={{ margin: 0, textAlign: 'center' }}>Donnez une ville à vos jours et placez des lieux : le trajet se dessinera ici.</p>}
      {msg && <p className="sub" role="status" style={{ margin: 0, textAlign: 'center' }}>{msg}</p>}
      <button className="btn" disabled={!file} onClick={share}><Icon name="share" /> Partager</button>
    </div>
  );
}
