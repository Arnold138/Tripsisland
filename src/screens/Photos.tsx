import { useCallback, useEffect, useRef, useState } from 'react';
import { useOffline, useRefresh } from '../lib/offline';
import { authed } from '../lib/tripdata';
import { fetchPhotos, removeFiles } from '../lib/album';
import { importPhotos, importSummary } from '../lib/importer';
import { supabase } from '../lib/supabase';
import Polaroids, { withDates, type Shot } from './Polaroids';

type State = { text: string; part?: number; retry?: File[] };

export default function Photos({ tripId, place }: { tripId: string; place: { lat: number | null; lon: number | null } }) {
  const [photos, setPhotos] = useState<Shot[]>([]);
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const offline = useOffline();
  const later = useRef<ReturnType<typeof setTimeout>>();

  const load = useCallback(async () => {
    if (!(await authed())) return;
    const list = await fetchPhotos(tripId).catch(() => null);
    if (list) setPhotos(await withDates(list, place)); // hors ligne : on garde ce qui est affiché
  }, [tripId, place.lat, place.lon]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load();
    // Trente photos d'un coup donnent trente signaux : une seule lecture toutes les deux secondes suffit.
    const soon = () => { later.current ??= setTimeout(() => { later.current = undefined; load(); }, 2000); };
    const ch = supabase.channel('photos-' + tripId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'photos', filter: `trip_id=eq.${tripId}` }, soon).subscribe();
    return () => { clearTimeout(later.current); later.current = undefined; supabase.removeChannel(ch); };
  }, [tripId, load]);

  useRefresh(load);

  const add = async (files: File[]) => {
    if (!files.length || busy) return;
    setBusy(true);
    const step = (done: number) => setState({ text: `${done} sur ${files.length}. Gardez l’app ouverte.`, part: done / files.length });
    step(0);
    try {
      const r = await importPhotos(tripId, place, files, step);
      setState({ text: importSummary(r), retry: r.failed.length ? r.failed : undefined });
    } catch { setState({ text: 'L’ajout s’est arrêté. Les photos déjà parties sont gardées.', retry: files }); }
    setBusy(false);
    load();
  };
  const remove = async (p: Shot) => {
    const { error } = await supabase.from('photos').delete().eq('id', p.id);
    if (error) { setState({ text: 'La photo n’a pas pu être supprimée.' }); return; }
    setPhotos((l) => l.filter((x) => x.id !== p.id));
    await removeFiles([p.path]);
  };

  return (
    <div className="photos">
      {photos.length > 0 && <Polaroids photos={photos} first={6} onRemove={remove} />}
      {photos.length === 0 && !busy && <p className="sub" style={{ textAlign: 'center' }}>{offline ? 'Les photos s’affichent avec du réseau.' : 'Pas encore de photos pour ce voyage.'}</p>}
      <label className="btn ghost" style={{ cursor: 'pointer', opacity: offline || busy ? 0.5 : 1 }}>
        {busy ? 'Ajout en cours' : 'Ajouter des photos'}
        <input type="file" accept="image/*" multiple hidden disabled={offline || busy}
          onClick={() => setState({ text: 'Après votre choix, l’iPhone prépare les photos : cela peut prendre une minute.' })}
          onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ''; add(l); }} />
      </label>
      <div className="photo-state" role="status">
        {state?.part != null && <i style={{ ['--part' as string]: state.part }} />}
        <p>{state?.text ?? 'Sur iPhone, au moment du choix : « Options », puis « Lieu », pour les ranger par ville.'}</p>
      </div>
      {state?.retry && <button className="btn sm" disabled={offline || busy} onClick={() => add(state.retry!)}>Réessayer</button>}
    </div>
  );
}
