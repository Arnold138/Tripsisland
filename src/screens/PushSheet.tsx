import { useEffect, useState } from 'react';
import { useOffline } from '../lib/offline';
import { disablePush, enablePush, pushKey, pushState, testPush, type PushState } from '../lib/push';

/** Réglage des notifications de ce téléphone. */
export default function PushSheet({ userId, partnerName, onClose }: { userId: string; partnerName: string; onClose: () => void }) {
  const offline = useOffline();
  const [state, setState] = useState<PushState | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { pushState(userId).then(setState, () => setState('unsupported')); }, [userId]);
  useEffect(() => {
    if (state !== 'off' || offline) return;
    pushKey().then(() => { setReady(true); setErr(null); }, () => setErr('Notifications indisponibles pour le moment, réessaie plus tard.'));
  }, [state, offline]);

  const run = async (f: () => Promise<void>, failed: string) => {
    setBusy(true); setErr(null); setMsg(null);
    try { await f(); } catch { setErr(failed); }
    setBusy(false);
  };
  const enable = () => run(async () => setState(await enablePush(userId)), 'Activation impossible, réessaie.');
  const disable = () => run(async () => { await disablePush(); setState('off'); }, 'Désactivation impossible, réessaie.');
  const test = () => run(async () => {
    if (!(await testPush())) throw new Error();
    setMsg('Envoyée : elle arrive dans quelques secondes.');
  }, 'Essai impossible. Attends 15 secondes et réessaie.');

  return (
    <>
      <div className="sheet-back" onClick={onClose} />
      <div className="sheet" role="dialog" aria-label="Notifications">
        <p className="mono" style={{ margin: 0 }}>Ce téléphone</p>
        <h2>Notifications</h2>
        <p className="sub" style={{ margin: 0 }}>Reçois une notification quand {partnerName} t’écrit ou quand vous avez un match, même si l’app est fermée. Chacun active la sienne.</p>
        {state === 'install' && (
          <ol className="steps">
            <li>Dans Safari, touche <b>Partager</b>, puis <b>Sur l’écran d’accueil</b>.</li>
            <li>Ouvre TripIsland depuis sa nouvelle icône.</li>
            <li>Reviens ici pour activer les notifications.</li>
          </ol>
        )}
        {state === 'unsupported' && <p className="err">Ce navigateur ne reçoit pas les notifications. Sur iPhone, il faut iOS 16.4 ou plus récent.</p>}
        {state === 'denied' && <p className="err">Les notifications sont refusées. Autorise-les dans les réglages du téléphone : Notifications, puis TripIsland.</p>}
        {state === 'off' && <button className="btn" disabled={busy || offline || !ready} onClick={enable}>{busy ? 'Activation…' : 'Activer les notifications'}</button>}
        {state === 'on' && (
          <>
            <p className="added" role="status">Activées sur ce téléphone</p>
            <button className="btn" disabled={busy || offline} onClick={test}>M’envoyer un essai</button>
            <button className="btn ghost" disabled={busy || offline} onClick={disable}>Désactiver</button>
          </>
        )}
        {msg && <p className="sub" role="status" style={{ margin: 0 }}>{msg}</p>}
        {offline && <p className="sub" style={{ margin: 0 }}>Il faut du réseau pour changer ce réglage.</p>}
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn ghost" onClick={onClose}>Fermer</button>
      </div>
    </>
  );
}
