import { useRef, useState } from 'react';
import { supabase, type Capture } from '../lib/supabase';
import { analyze, toActivity } from '../lib/captures';
import { mapsLink, sourceName } from '../lib/logic';
import { shortAddr } from './ActivityDetails';
import { useOffline } from '../lib/offline';
import Icon from './Icon';

/** Bouton qui ouvre la photothèque pour choisir une capture d'écran. */
export function CaptureButton({ label, onPick, disabled, className = 'pill' }: { label: string; onPick: (f: File) => void; disabled?: boolean; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={() => input.current?.click()}><Icon name="photo" size={18} /> {label}</button>
      <input ref={input} type="file" accept="image/*" hidden aria-label={label}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPick(f); }} />
    </>
  );
}

/** Ce que l'IA a trouvé dans un post : on ajoute ou on ignore chaque lieu d'un appui. */
export default function CaptureCard({ capture, onChange }: { capture: Capture; onChange: (c: Capture) => void }) {
  const [working, setBusy] = useState(false);
  const offline = useOffline();
  const busy = working || offline;
  const [err, setErr] = useState<string | null>(null);
  const lock = useRef(false);
  const run = async (f: () => Promise<void>) => {
    if (lock.current) return; // un appui = une seule action
    lock.current = true; setBusy(true); setErr(null);
    try { await f(); } finally { lock.current = false; setBusy(false); }
  };
  const save = async (patch: Partial<Pick<Capture, 'status' | 'places'>>) => {
    const { error } = await supabase.from('captures').update(patch).eq('id', capture.id);
    if (error) setErr('Enregistrement impossible, réessaie.'); else onChange({ ...capture, ...patch });
  };
  const settle = (i: number, state: 'added' | 'skipped') => {
    const places = capture.places.map((p, k) => (k === i ? { ...p, state } : p));
    return save({ places, status: places.every((p) => p.state) ? 'done' : 'pending' });
  };
  const add = (i: number) => run(async () => {
    const { error } = await supabase.from('activities').insert(toActivity(capture, capture.places[i]));
    if (error) { setErr('Ajout impossible, réessaie.'); return; }
    await settle(i, 'added');
  });
  const site = sourceName(capture.source_url);

  return (
    <article className="capture" aria-label={site ? `Post ${site}` : 'Capture d’écran'}>
      <header className="capture-head">
        <span className="mono">{site ? `Vu sur ${site}` : 'Capture d’écran'}</span>
        {capture.source_url && <a href={capture.source_url} target="_blank" rel="noopener noreferrer">Voir le post ›</a>}
      </header>

      {capture.status === 'waiting' ? (
        <>
          <p className="sub" style={{ margin: 0 }}>{site ?? 'Ce site'} ne laisse pas lire ce post. Ajoute une capture d’écran où l’on voit le nom ou la légende.</p>
          <div className="row">
            <button className="pill" disabled={busy} onClick={() => run(() => save({ status: 'done' }))}>Ignorer</button>
            <CaptureButton className="pill dark" label={working ? 'Lecture…' : 'Capture'} disabled={busy} onPick={(f) => run(async () => {
              const r = await analyze({ tripId: capture.trip_id, image: f, captureId: capture.id });
              if (r.error || !r.capture) setErr(r.error ?? 'Analyse impossible, réessaie.'); else onChange(r.capture);
            })} />
          </div>
        </>
      ) : (
        <>
          {capture.summary && <p className="sub" style={{ margin: 0 }}>{capture.summary}</p>}
          {capture.places.length === 0 && <p className="sub" style={{ margin: 0 }}><b>Aucun lieu précis trouvé.</b> Essaie avec une capture où le nom est visible, ou tape le nom.</p>}
          {capture.places.map((f, i) => {
            const closed = !!f.place?.status && f.place.status !== 'OPERATIONAL';
            return (
              <div key={i} className="found">
                <div className="found-top">{f.city && <span className="city-chip"><Icon name="pin" size={14} />{f.city}</span>}{f.tag && f.tag !== 'AUTRE' && <span className="tag">{f.tag}</span>}</div>
                <b>{f.place?.name || f.name}</b>
                {f.place && f.place.name.toLowerCase() !== f.name.toLowerCase() && <small>Dans le post : {f.name}</small>}
                {f.summary && <span className="m">{f.summary}</span>}
                {f.place
                  ? <a className="where" href={mapsLink({ title: f.place.name, address: f.place.address, place_id: f.place.id })} target="_blank" rel="noopener noreferrer"><Icon name="pin" size={15} />{shortAddr(f.place.address)} · Vérifier ›</a>
                  : <span className="found-warn">Lieu non trouvé sur Google : vérifie le nom.</span>}
                {closed && <span className="found-warn">{f.place!.status === 'CLOSED_PERMANENTLY' ? 'Fermé définitivement' : 'Fermé temporairement'} selon Google.</span>}
                {f.state ? (
                  <span className={'found-state' + (f.state === 'added' ? ' ok' : '')}>{f.state === 'added' ? 'Ajouté dans « À placer »' : 'Ignoré'}</span>
                ) : (
                  <div className="row">
                    <button className="pill" disabled={busy} onClick={() => run(() => settle(i, 'skipped'))}>Ignorer</button>
                    <button className="pill dark" disabled={busy} onClick={() => add(i)}><Icon name="plus" size={18} /> Ajouter</button>
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}
      {err && <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>}
    </article>
  );
}
