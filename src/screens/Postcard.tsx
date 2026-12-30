import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchPhotos } from '../lib/album';
import { dayReader } from '../lib/cities';
import { useRefresh } from '../lib/offline';
import { cardChoices, CH, crop, CW, MAX_TO, MAX_WORDS, type Choice } from '../lib/postcard';
import { cardFile, cardFonts, drawBack, drawFront, inkGrain, openPhoto, PHOTO_BOX } from '../lib/postcarddraw';
import { shareImage } from '../lib/share';
import { authed } from '../lib/tripdata';
import Icon from './Icon';
import { withDates, type Shot } from './Polaroids';
import { EDGE, M } from './Stamps';
import type { TripData } from './Trip';

type Draft = { words: string; to: string };

/** Ouvre la carte postale. Le brouillon reste si on la ferme par erreur. */
export default function PostcardButton({ d }: { d: TripData }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>({ words: '', to: '' });
  return (
    <>
      <button className="story-open" onClick={() => setOpen(true)}><i><Icon name="postcard" size={18} /></i><span><b>Une carte postale</b><small>Une photo et un mot, pour vos proches</small></span></button>
      {open && <Postcard d={d} draft={draft} setDraft={setDraft} onClose={() => setOpen(false)} />}
    </>
  );
}

function Postcard({ d, draft, setDraft, onClose }: { d: TripData; draft: Draft; setDraft: (x: Draft) => void; onClose: () => void }) {
  const { trip, acts, plans } = d;
  const [list, setList] = useState<Choice<Shot>[] | null | undefined>(); // undefined : lecture en cours ; null : illisible
  const [id, setId] = useState<string | null>(null);
  const [photo, setPhoto] = useState<{ id: string; img: HTMLImageElement } | null>(null);
  const [broken, setBroken] = useState(false);
  const [at, setAt] = useState(0.4); // cadrage
  const [back, setBack] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const recto = useRef<HTMLCanvasElement>(null), verso = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; at: number } | null>(null);

  const load = useCallback(async () => {
    const next = await (async () => {
      if (!(await authed())) return null;
      const shots = await withDates(await fetchPhotos(trip.id), trip);
      return cardChoices(trip, shots.filter((p) => p.url), acts, Object.values(plans), await dayReader(trip));
    })().catch(() => null);
    setList((old) => next ?? old ?? null); // réseau perdu : on garde ce qui est affiché
  }, [trip, acts, plans]);
  useEffect(() => { load(); }, [load]);
  useRefresh(load);

  const pick = list?.find((c) => c.photo.id === id) ?? list?.[0];
  const pickId = pick?.photo.id, url = pick?.photo.url;
  useEffect(() => {
    if (!pickId || !url || photo?.id === pickId) return;
    let live = true;
    setBroken(false);
    openPhoto(url).then((img) => { if (live) { setAt(0.4); setPhoto({ id: pickId, img }); } }, () => { if (live) setBroken(true); });
    return () => { live = false; };
  }, [pickId, url, photo?.id]);

  const img = photo && photo.id === pickId ? photo.img : null;
  const city = pick?.city ?? '', stamp = pick?.stamp, look = stamp ? JSON.stringify(stamp) : '';
  useEffect(() => {
    let live = true;
    setFile(null);
    if (!img || !stamp) return;
    const t = setTimeout(async () => { // laisse finir de taper ou de glisser avant de fabriquer l'image
      const [ink] = await Promise.all([inkGrain(), cardFonts(draft.words + draft.to, city + stamp.label)]);
      const f = recto.current, b = verso.current, fg = f?.getContext('2d'), bg = b?.getContext('2d');
      if (!live || !f || !b || !fg || !bg) return;
      drawFront(fg, img, city, at);
      drawBack(bg, img, draft.words, draft.to, stamp, { edge: EDGE[stamp.shape].d, inner: EDGE[stamp.shape].inner, motif: M[stamp.motif] }, ink);
      if (!back) return;
      try { const made = await cardFile(f, b); if (live) setFile(made); } catch { if (live) setMsg('L’image n’a pas pu être préparée. Revenez à la photo et réessayez.'); }
    }, back ? 120 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [img, city, look, at, draft.words, draft.to, back]); // eslint-disable-line react-hooks/exhaustive-deps

  const leave = useCallback(() => { setMsg(null); if (back) setBack(false); else onClose(); }, [back, onClose]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') leave(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [leave]);

  const cut = img && crop(img.naturalWidth, img.naturalHeight, PHOTO_BOX.w, PHOTO_BOX.h, at);
  const loose = !!cut && cut.hidden > 0.04; // la photo dépasse : on peut choisir ce qu'on voit
  const move = (e: React.PointerEvent<HTMLElement>) => {
    const s = drag.current;
    if (!s || !cut || !img) return;
    const k = PHOTO_BOX.w / CW * e.currentTarget.clientWidth / cut.sw; // pixels de l'écran pour un pixel de la photo
    const by = cut.tall ? (e.clientY - s.y) / ((img.naturalHeight - cut.sh) * k) : (e.clientX - s.x) / ((img.naturalWidth - cut.sw) * k);
    setAt(Math.max(0, Math.min(1, s.at - by)));
  };
  const share = async () => { if (file) { setMsg(null); setMsg(await shareImage(file)); } };

  return (
    <div className="search-screen book-screen card-screen" role="dialog" aria-modal="true" aria-label="Carte postale">
      <header className="trip-head">
        <button className="icon-btn" onClick={leave} aria-label={back ? 'Revenir à la photo' : 'Fermer la carte postale'}><Icon name="back" /></button>
        <h1 style={{ flex: 1 }}>{back ? 'Le mot' : 'La photo'}</h1>
      </header>

      {list === undefined && <p className="sub" role="status">Vos photos arrivent.</p>}
      {list === null && <p className="sub">Les photos s’affichent avec du réseau.</p>}
      {list?.length === 0 && <div className="empty"><p>Ajoutez d’abord une photo, dans « Photos souvenirs ».</p></div>}

      {pick && (
        <>
          <div className={`postcard${back ? ' back' : ''}${img ? '' : ' wait'}`} style={{ touchAction: !back && loose ? (cut!.tall ? 'none' : 'pan-y') : undefined }}
            onPointerDown={(e) => { if (!back && loose) { drag.current = { x: e.clientX, y: e.clientY, at }; e.currentTarget.setPointerCapture(e.pointerId); } }}
            onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
            <div>
              <canvas ref={recto} width={CW} height={CH} role="img" aria-hidden={back} aria-label={`Recto : ${city}${pick.photo.short ? `, ${pick.photo.short}` : ''}`} />
              <canvas ref={verso} width={CW} height={CH} role="img" aria-hidden={!back} aria-label={`Verso, tampon ${pick.stamp.label}`} />
            </div>
          </div>
          {broken && <p className="err" role="alert">Cette photo n’a pas pu être chargée. Choisissez-en une autre, ou réessayez avec du réseau.</p>}

          {!back && (
            <>
              <p className="sub card-hint">{loose ? 'Glissez sur la carte pour cadrer la photo.' : 'Vos photos du voyage'}</p>
              <div className="card-picks" role="group" aria-label="Vos photos du voyage">
                {list!.map((c, i) => (
                  <button key={c.photo.id} aria-pressed={c.photo.id === pickId} aria-label={`Photo ${i + 1}, ${c.city}${c.photo.short ? `, ${c.photo.short}` : ''}`} onClick={() => { setId(c.photo.id); setBroken(false); }}>
                    <img src={c.photo.mini} alt="" loading="lazy" decoding="async" />
                  </button>
                ))}
              </div>
              <button className="btn card-go" disabled={!img} onClick={() => { setBack(true); document.querySelector('.card-screen')?.scrollTo(0, 0); }}>Retourner et écrire</button>
            </>
          )}
          {back && (
            <>
              <div className="field"><label htmlFor="card-words">Votre mot</label>
                <textarea id="card-words" className="input area" rows={4} maxLength={MAX_WORDS} value={draft.words} placeholder="Coucou vous deux !" onChange={(e) => setDraft({ ...draft, words: e.target.value })} /></div>
              <div className="field"><label htmlFor="card-to">Pour</label>
                <input id="card-to" className="input" maxLength={MAX_TO} value={draft.to} placeholder="Papa, Maman" autoComplete="off" onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></div>
              {msg && <p className="sub" role="status" style={{ margin: 0, textAlign: 'center' }}>{msg}</p>}
              <button className="btn card-go" disabled={!file} onClick={share}><Icon name="share" /> Envoyer la carte</button>
            </>
          )}
        </>
      )}
    </div>
  );
}
