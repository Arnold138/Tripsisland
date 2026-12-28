import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchCity, type CityAlbum, type CitySpot } from '../lib/cities';
import { useRefresh } from '../lib/offline';
import Icon from './Icon';
import Polaroids, { withDates, type Shot } from './Polaroids';
import { Stamp } from './Stamps';

const count = (n: number, w: string) => `${n} ${w}${n > 1 ? 's' : ''}`;

/** Une ville du globe : ses photos en polaroïds, puis ses tampons. */
export default function CityPage({ spot, onClose, onOpenTrip }: { spot: CitySpot; onClose: () => void; onOpenTrip: (tripId: string) => void }) {
  const [album, setAlbum] = useState<(Omit<CityAlbum, 'photos'> & { photos: Shot[] }) | null | undefined>();
  const load = useCallback(async () => {
    const a = await fetchCity(spot);
    const next = a && { ...a, photos: await withDates(a.photos, a.trip) };
    // Réseau perdu en route : on garde ce qui est affiché.
    setAlbum((old) => (old && (!next || next.offline) ? old : next));
  }, [spot.key, spot.tripId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  useRefresh(load);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose]);

  const sum = [spot.photos && count(spot.photos, 'photo'), spot.stamps && count(spot.stamps, 'tampon')].filter(Boolean).join(' · ');
  return createPortal(
    <div className="search-screen stamps-screen city-page" role="dialog" aria-modal="true" aria-label={spot.city}>
      <header className="trip-head">
        <button className="icon-btn" onClick={onClose} aria-label="Fermer la ville"><Icon name="back" /></button>
        <div style={{ flex: 1, minWidth: 0 }}><h1>{spot.city}</h1><p className="mono" style={{ margin: 0 }}>{sum}</p></div>
      </header>
      {album === null && <p className="sub">Cette ville s’affiche avec du réseau.</p>}
      {album?.offline && spot.photos > 0 && <p className="sub">Les photos s’affichent avec du réseau.</p>}
      {album && album.photos.length > 0 && <Polaroids photos={album.photos} />}
      {album && album.stamps.length > 0 && (
        <section className="stamp-page" aria-label="Tampons">
          <div className="city-head" style={{ marginTop: 0 }}><h3>Tampons</h3><span className="mono">{album.stamps.length}</span></div>
          <div className="stamp-grid">{album.stamps.map((a) => <Stamp key={a.id} a={a} />)}</div>
        </section>
      )}
      <button className="btn ghost" onClick={() => onOpenTrip(spot.tripId)}>Ouvrir le voyage</button>
    </div>, document.body);
}
