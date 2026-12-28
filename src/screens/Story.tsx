import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl, { type GeoJSONSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { fetchPhotos, type AlbumPhoto } from '../lib/album';
import { fmtKm, km } from '../lib/logic';
import { cosyStyle } from '../lib/mapstyle';
import { isDark } from '../lib/theme';
import { buildStory, groupPhotos, type Pt } from '../lib/story';
import { localTime, zoneOf } from '../lib/zone';
import { arc, HOME } from '../lib/arc';
import Icon from './Icon';
import { longDay, type TripData } from './Trip';

const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? 's' : ''}`;
// Grand arc pour un vol, trait droit pour le reste.
const leg = (a: Pt, b: Pt): [number, number][] => (km(a, b) > 300 ? arc(a, b) : [[a.lon, a.lat], [b.lon, b.lat]]);
const line = (pts: Pt[], now: boolean) => ({
  type: 'Feature' as const, properties: { now },
  geometry: { type: 'MultiLineString' as const, coordinates: pts.slice(1).map((p, i) => leg(pts[i], p)) }
});

/** Récit plein écran : le globe, puis une étape par jour, puis le bilan. */
export default function Story({ d, onClose }: { d: TripData; onClose: () => void }) {
  const { trip, days, acts, plans } = d;
  const [photos, setPhotos] = useState<AlbumPhoto[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [viewer, setViewer] = useState<{ list: AlbumPhoto[]; i: number } | null>(null);
  const [ready, setReady] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const marks = useRef<maplibregl.Marker[]>([]);

  useEffect(() => {
    let alive = true;
    fetchPhotos(trip.id).then((p) => alive && setPhotos(p)).catch(() => { if (alive) { setFailed(true); setPhotos([]); } });
    return () => { alive = false; };
  }, [trip.id]);

  const when = (iso: string, p?: AlbumPhoto) => localTime(iso, zoneOf(p, trip));
  const story = useMemo(() => photos && buildStory({
    days, acts, photos, when, cities: Object.fromEntries(Object.values(plans).map((p) => [p.day, p.city]))
  }), [photos, days, acts, plans]); // eslint-disable-line react-hooks/exhaustive-deps

  const last = (story?.chapters.length ?? 0) + 1; // 0 = départ, 1…n = jours, n + 1 = bilan
  const at = Math.min(step, last);
  const chapter = story?.chapters[at - 1] ?? null;
  const empty = !!story && !story.chapters.length && !story.loose.length;
  const go = (n: number) => { setPlaying(false); setStep(Math.max(0, Math.min(last, n))); };

  // Lecture automatique : un peu plus longue quand il y a des photos à regarder.
  useEffect(() => {
    if (!playing || viewer) return;
    if (at >= last) { setPlaying(false); return; }
    const t = setTimeout(() => setStep(at + 1), chapter?.photos.length ? 7500 : 5500);
    return () => clearTimeout(t);
  }, [playing, viewer, at, last, chapter]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    close.current?.focus();
    return () => { document.body.style.overflow = overflow; before?.focus?.(); };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { if (viewer) setViewer(null); else onClose(); }
      else if (!viewer && e.key === 'ArrowRight') go(at + 1);
      else if (!viewer && e.key === 'ArrowLeft') go(at - 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  useEffect(() => {
    let alive = true;
    cosyStyle('city').then((style) => {
      if (!alive || !box.current) return;
      const m = new maplibregl.Map({
        container: box.current, style: { ...style, projection: { type: 'globe' } }, center: [60, 30], zoom: 0.6, maxZoom: 17,
        attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false
      });
      m.touchZoomRotate.disableRotation();
      const stop = () => setPlaying(false);
      m.on('mousedown', stop); m.on('touchstart', stop); m.on('wheel', stop);
      m.on('load', () => {
        box.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
        m.addSource('trail', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        const layout = { 'line-cap': 'round', 'line-join': 'round' } as const;
        m.addLayer({ id: 'trail-past', type: 'line', source: 'trail', filter: ['!', ['get', 'now']], layout, paint: { 'line-color': isDark() ? '#F4F3EF' : '#0E0E0E', 'line-opacity': 0.45, 'line-width': 2, 'line-dasharray': [0.1, 2.2] } });
        m.addLayer({ id: 'trail-halo', type: 'line', source: 'trail', filter: ['get', 'now'], layout, paint: { 'line-color': '#fff', 'line-width': 7 } });
        m.addLayer({ id: 'trail-now', type: 'line', source: 'trail', filter: ['get', 'now'], layout, paint: { 'line-color': '#FF4A1C', 'line-width': 3.5 } });
        setReady(true);
      });
      map.current = m;
    }).catch(() => { /* hors ligne : le récit reste lisible sans la carte */ });
    return () => { alive = false; map.current?.remove(); map.current = null; };
  }, []);

  // Trait, repères et caméra de l'étape affichée.
  useEffect(() => {
    const m = map.current; if (!m || !ready || !story) return;
    const { chapters } = story;
    const everything = chapters.flatMap((c) => c.path);
    const target = trip.lat != null && trip.lon != null ? { lat: trip.lat, lon: trip.lon } : everything[0];
    const past = chapters.slice(0, Math.max(0, at - 1)).flatMap((c) => c.path);
    const flight = target ? [HOME, everything[0] ?? target] : [];
    (m.getSource('trail') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: at === 0 ? [line(flight, true)]
        : at === last ? [line(flight, false), line(everything, true)]
          : [line(flight, false), line(past, false), line([...past.slice(-1), ...(chapter?.path ?? [])], true)]
    });

    marks.current.forEach((k) => k.remove());
    marks.current = [];
    const mark = (el: HTMLElement, p: Pt, opts: maplibregl.MarkerOptions = {}) => marks.current.push(new maplibregl.Marker({ element: el, ...opts }).setLngLat([p.lon, p.lat]).addTo(m));
    const shots = at === last ? chapters.flatMap((c) => c.photos) : chapter?.photos ?? [];
    chapter?.acts.forEach((a, i) => {
      if (a.lat == null || a.lon == null) return;
      const el = document.createElement('span'); el.className = 'mpin'; el.textContent = String(i + 1);
      mark(el, { lat: a.lat, lon: a.lon });
    });
    for (const g of groupPhotos(shots, chapter?.path ?? everything)) {
      const el = document.createElement('button'); el.className = 'photo-pin';
      el.setAttribute('aria-label', plural(g.photos.length, 'photo') + ' ici');
      if (g.photos[0].mini) { const img = document.createElement('img'); img.src = g.photos[0].mini; img.alt = ''; el.append(img); }
      if (g.photos.length > 1) { const b = document.createElement('b'); b.textContent = String(g.photos.length); el.append(b); }
      el.addEventListener('click', (e) => { e.stopPropagation(); setPlaying(false); setViewer({ list: g.photos, i: 0 }); });
      mark(el, g, { anchor: 'bottom', offset: [0, -14] }); // au-dessus du numéro de l'activité
    }

    // Zone libre entre l'en-tête et la carte de texte ; sur un écran trop bas, on centre simplement.
    const bottom = (card.current?.offsetHeight ?? 220) + 50;
    const padding = m.getContainer().clientHeight - 130 - bottom > 100 ? { top: 130, bottom, left: 50, right: 50 } : 40;
    if (at === 0) {
      const mid = target ? arc(HOME, target)[32] ?? [target.lon, target.lat] : [HOME.lon, HOME.lat];
      // offset et non padding : flyTo garderait ce padding, qui s'ajouterait ensuite à celui de fitBounds.
      m.flyTo({ center: [mid[0], Math.min(35, mid[1])], zoom: 0.9, offset: [0, (90 - bottom) / 2], duration: 1600 });
      return;
    }
    const view = at === last ? everything : chapter?.path ?? [];
    if (!view.length) return; // jour sans lieu connu : la carte reste où elle est
    const b = new maplibregl.LngLatBounds();
    view.forEach((p) => b.extend([p.lon, p.lat]));
    m.fitBounds(b, { padding, maxZoom: 13.5, duration: 2200 });
  }, [ready, story, at]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (list: AlbumPhoto[], i: number) => { setPlaying(false); setViewer({ list, i }); };
  const strip = (list: AlbumPhoto[]) => list.length > 0 && (
    <div className="story-strip" key={at}>
      {list.map((p, i) => (
        <button key={p.id} onClick={() => open(list, i)} aria-label={`Agrandir la photo ${i + 1} sur ${list.length}`}>{p.mini && <img src={p.mini} alt="" loading="lazy" />}</button>
      ))}
    </div>
  );
  const nPhotos = photos?.length ?? 0;

  return (
    <div className="story" role="dialog" aria-modal="true" aria-label={`Récit du voyage ${trip.title}`}>
      <div ref={box} className="story-map" />
      <div className="story-top">
        <div className="story-bars" aria-hidden="true">{Array.from({ length: last + 1 }, (_, i) => <i key={i} className={i <= at ? 'on' : ''} />)}</div>
        <div className="story-head">
          {story?.mode === 'prevu' && !empty ? <span className="story-flag">Parcours prévu</span> : <span />}
          <button ref={close} className="icon-btn" onClick={onClose} aria-label="Fermer le récit"><Icon name="close" /></button>
        </div>
      </div>

      <div className="story-card" ref={card}>
        <div className="story-text" aria-live={playing ? 'off' : 'polite'}>
          {!story ? <p className="sub">Préparation du récit…</p> : at === 0 ? (
            <>
              <p className="mono">{trip.start_date && trip.end_date ? `${longDay(trip.start_date)} → ${longDay(trip.end_date)}` : 'Votre voyage'}</p>
              <h2>{trip.title}</h2>
              <p className="sub">{empty ? 'Cochez « C’est fait » sur vos activités ou ajoutez des photos : le récit se construit tout seul.'
                : story.mode === 'prevu' ? 'Voici votre parcours prévu. Pendant le voyage, il laissera place à ce que vous avez vraiment fait, avec vos photos.'
                  : `${plural(story.chapters.length, 'jour')} à revivre · ${plural(story.places, 'activité')}${failed ? '' : ` · ${plural(nPhotos, 'photo')}`}`}</p>
              {failed && <p className="err">Vos photos n’ont pas pu être chargées. Vérifiez la connexion, puis rouvrez le récit.</p>}
            </>
          ) : at === last ? (
            <>
              <p className="mono">{story.mode === 'prevu' ? 'Le parcours en entier' : 'Tout le voyage'}</p>
              <h2>{trip.title}, à deux</h2>
              <div className="story-stats">
                <span><b>{story.chapters.length}</b>{story.chapters.length > 1 ? 'jours' : 'jour'}</span>
                <span><b>{story.places}</b>{story.places > 1 ? 'activités' : 'activité'}</span>
                {story.mode === 'souvenirs' && <span><b>{failed ? '–' : nPhotos}</b>{nPhotos > 1 ? 'photos' : 'photo'}</span>}
                <span><b>{fmtKm(story.km)}</b>à vol d’oiseau</span>
              </div>
              {story.loose.length > 0 && <><p className="mono">Photos sans date de voyage</p>{strip(story.loose)}</>}
            </>
          ) : chapter && (
            <>
              <p className="mono">{chapter.n ? `Jour ${chapter.n} · ` : ''}{longDay(chapter.day)}</p>
              <h2>{chapter.city ?? (chapter.n ? `Jour ${chapter.n}` : trip.title)}</h2>
              {chapter.acts.length > 0 && <ol className="story-acts">{chapter.acts.map((a) => <li key={a.id}>{a.title}{a.time && <small>{a.time}</small>}</li>)}</ol>}
              {strip(chapter.photos)}
            </>
          )}
        </div>
        {!empty && (
          <div className="story-nav">
            <button className="icon-btn" onClick={() => go(at - 1)} disabled={at === 0} aria-label="Étape précédente"><Icon name="back" /></button>
            <button className="btn sm" disabled={!story} onClick={() => { if (at === last) setStep(0); else if (!playing) setStep(at + 1); setPlaying(at === last || !playing); }}>
              <Icon name={playing ? 'pause' : 'play'} size={16} />{playing ? 'Pause' : at === last ? 'Revoir' : at === 0 ? 'Lancer le récit' : 'Lecture'}
            </button>
            <button className="icon-btn next" onClick={() => go(at + 1)} disabled={!story || at === last} aria-label="Étape suivante"><Icon name="back" /></button>
          </div>
        )}
      </div>
      {viewer && <Viewer {...viewer} caption={(p) => { if (!p.taken_at) return 'Date inconnue'; const w = when(p.taken_at, p); return `${longDay(w.day)} · ${w.time}`; }} onClose={() => setViewer(null)} />}
    </div>
  );
}

/** Photos en grand : on glisse de l'une à l'autre. */
function Viewer({ list, i, caption, onClose }: { list: AlbumPhoto[]; i: number; caption: (p: AlbumPhoto) => string; onClose: () => void }) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { const r = row.current; if (r) r.scrollLeft = r.clientWidth * i; }, [i]);
  return (
    <div className="story-viewer" role="dialog" aria-modal="true" aria-label="Photos en grand">
      <div className="story-slides" ref={row}>
        {list.map((p, k) => <figure key={p.id}><img src={p.url} alt="" loading="lazy" /><figcaption className="mono">{caption(p)}{list.length > 1 ? ` · ${k + 1} / ${list.length}` : ''}</figcaption></figure>)}
      </div>
      <button className="btn ghost sm" onClick={onClose} autoFocus>Fermer</button>
    </div>
  );
}
