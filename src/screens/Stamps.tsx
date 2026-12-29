import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { Activity } from '../lib/supabase';
import { stampOf, stampPages, type Motif, type Shape } from '../lib/stamps';
import encre from '../assets/encre.png';
import Icon from './Icon';
import type { TripData } from './Trip';

if (typeof document !== 'undefined') document.documentElement.style.setProperty('--encre', `url(${encre})`); // grain de l'encre, partagé par tous les tampons

// Motifs pleins, dessinés autour de (0, 0) dans un carré d'environ 56 × 46.
export const M: Record<Motif, string> = {
  plane: 'M-4 -23h8l3 16 21 12v7L6 7 4 17l7 5v4L0 23l-11 3v-4l7-5L-6 7l-22 5V5L-7 -7z',
  train: 'M-15 -23h30a7 7 0 0 1 7 7v26a7 7 0 0 1-7 7h-30a7 7 0 0 1-7-7v-26a7 7 0 0 1 7-7zM-16 -15v13h32v-13zM-13 6a3.5 3.5 0 1 0 .01 0zM13 6a3.5 3.5 0 1 0 .01 0zM-16 20h7l-5 6h-8zM16 20h-7l5 6h8z',
  castle: 'M0 -26l12 9h-5v6h12l6 8h-6v9h9l5 8h-5v11H-28V14h-5l5-8h9v-9h-6l6-8h12v-6h-5zM-5 13v12H5V13z',
  torii: 'M-32 -23q32 7 64 0v8q-32 6-64 0zM-23 -4h46v6h-46zM-20 -13h7v38h-7zM13 -13h7v38h-7zM-3 -13h6v10h-6z',
  temple: 'M-30 -4Q-14 -8 -8 -20h16Q14 -8 30 -4v6h-60zM-3 -26h6v7h-6zM-22 5h7v15h-7zM-5 5H5v15H-5zM15 5h7v15h-7zM-29 21h58v5h-58z',
  onsen: 'M-28 4a28 17 0 0 0 56 0h-9a19 9 0 0 1-38 0zM-14 -4q-8 -7 0 -12t0 -10h6q7 6 0 12t0 10zM-3 -4q-8 -7 0 -12t0 -10h6q7 6 0 12t0 10zM8 -4q-8 -7 0 -12t0 -10h6q7 6 0 12t0 10z',
  house: 'M0 -25l30 25h-8v25H-22V0h-8zM-6 6v19H6V6z',
  bowl: 'M-29 0h58Q27 18 12 22v4h-24v-4Q-27 18 -29 0zM-6 -4L20 -26l4 4L3 -4zM-19 -4L6 -26l4 4L-9 -4z',
  glass: 'M-24 -24h48L4 2v18h12v6h-32v-6h12V2zM-12 -18l5 7H7l5-7z',
  lantern: 'M-9 -27H9v5H-9zM-14 -20h28q14 18 0 37h-28q-14 -19 0 -37zM-20 -9v3h40v-3zM-21 0v3h42V0zM-18 9v3h36V9zM-9 19H9v5H-9zM-2 24h4v5h-4z',
  mountain: 'M-34 24L-6 -23 5 -5l6-9 23 38zM-6 -13l-8 14 6-3 4 5 5-6 4 2z',
  art: 'M-28 -22h56v44h-56zM-22 -16v32h44v-32zM-18 12l12-18 8 11 5-6 11 13zM9 -11a4 4 0 1 0 .01 0z',
  fan: 'M-4 -27h8q22 2 22 17T6 6v20H-6V6q-20 -1 -20 -16T-4 -27zM-2 -20h4V1h-4zM-13 -10a4 4 0 1 0 .01 0zM13 -14a4 4 0 1 0 .01 0z',
  bag: 'M-22 -10h10v-3a12 12 0 0 1 24 0v3h10l4 35H-26zM-7 -10H7v-3a7 7 0 0 0-14 0z',
  compass: 'M0 -27a27 27 0 1 0 .01 0zM0 -20a20 20 0 1 1-.01 0zM12 -12L5 5l-17 7 7-17z',
  star: 'M0 -26l8 17 18 2-13 13 3 19L0 16l-16 9 3-19-13-13 18-2z'
};

const scallop = (() => { // bord dentelé, comme un timbre
  const n = 20, r = 71;
  const pt = (i: number, k = r) => { const t = (i / n) * 2 * Math.PI; return `${(Math.cos(t) * k).toFixed(1)} ${(Math.sin(t) * k).toFixed(1)}`; };
  return 'M' + pt(0) + Array.from({ length: n }, (_, i) => `Q${pt(i + 0.5, 79)} ${pt(i + 1)}`).join('') + 'z';
})();
export const EDGE: Record<Shape, { d: string; inner: number }> = {
  round: { d: 'M0 -74a74 74 0 1 0 .01 0z', inner: 0.87 },
  square: { d: 'M-54 -68h108a14 14 0 0 1 14 14v108a14 14 0 0 1-14 14h-108a14 14 0 0 1-14-14v-108a14 14 0 0 1 14-14z', inner: 0.88 },
  hexa: { d: 'M0 -77L67 -38.5v77L0 77-67 38.5v-77z', inner: 0.88 },
  scallop: { d: scallop, inner: 0.84 }
};

export function Stamp({ a }: { a: Activity }) {
  const s = stampOf(a), edge = EDGE[s.shape];
  const size = Math.max(9, Math.min(15, 98 / (s.label.length * 0.64)));
  return (
    <svg className="stamp" viewBox="-82 -82 164 164" role="img" aria-label={`Tampon ${s.label}${s.date ? ', ' + s.date : ''}`}
      style={{ color: s.color, ['--tilt' as string]: `${s.tilt}deg` }}>
      <path d={edge.d} fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" />
      <path d={edge.d} fill="none" stroke="currentColor" strokeWidth="1.6" transform={`scale(${edge.inner})`} />
      <path d={M[s.motif]} fill="currentColor" fillRule="evenodd" transform="translate(0 -20)" />
      <text y="28" textAnchor="middle" fill="currentColor" style={{ font: `700 ${size}px var(--sans)`, letterSpacing: '-.01em' }}>{s.label.toLocaleUpperCase('fr')}</text>
      <text y="44" textAnchor="middle" fill="currentColor" style={{ font: '500 11px var(--mono)' }}>{s.date}</text>
    </svg>
  );
}

/** Le tampon qui claque quand on touche « C'est fait ». */
export function StampHit({ a, onOpen, onClose }: { a: Activity; onOpen: () => void; onClose: () => void }) {
  useEffect(() => { const t = setTimeout(onClose, 3200); return () => clearTimeout(t); }, [a.id, onClose]);
  return createPortal(
    <div className="stamp-hit" role="status">
      <div className="stamp-paper" key={a.id}>
        <Stamp a={a} />
        <button className="btn sm" onClick={onOpen}>Voir le carnet</button>
      </div>
    </div>, document.body);
}

/** Carnet du voyage : une page par ville, un tampon par activité faite. */
export default function Stamps({ d, onClose }: { d: TripData; onClose: () => void }) {
  const pages = stampPages(d.acts, (x) => d.plans[x]?.city);
  const n = pages.reduce((k, p) => k + p.items.length, 0), left = d.acts.filter((a) => a.day && !a.done).length;
  return (
    <div className="search-screen book-screen stamps-screen" role="dialog" aria-modal="true" aria-label="Carnet de tampons">
      <header className="trip-head">
        <button className="icon-btn" onClick={onClose} aria-label="Fermer le carnet"><Icon name="back" /></button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1>Notre carnet</h1>
          <p className="mono" style={{ margin: 0 }}>{d.trip.title} · {n} tampon{n > 1 ? 's' : ''}{left && d.trip.status !== 'past' ? ` · ${left} à gagner` : ''}</p>
        </div>
      </header>
      {n === 0 && (
        <div className="stamp-page">
          <div className="stamp-grid" aria-hidden="true">{[0, 1, 2, 3].map((i) => <span key={i} className="stamp-ghost" />)}</div>
          <p className="sub" style={{ textAlign: 'center' }}>Touchez « C’est fait » sur une activité : son tampon arrive ici, chez vous deux.</p>
        </div>
      )}
      {pages.map((p) => (
        <section key={p.city} className="stamp-page" aria-label={p.city}>
          <div className="city-head" style={{ marginTop: 0 }}><h3>{p.city}</h3><span className="mono">{p.items.length}</span></div>
          <div className="stamp-grid">
            {p.items.map((a) => (
              <button key={a.id} onClick={() => { onClose(); d.go('days', a.day); }} aria-label={`${a.title}, voir le jour`}><Stamp a={a} /></button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
