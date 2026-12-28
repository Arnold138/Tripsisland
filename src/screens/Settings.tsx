import { useEffect, useState } from 'react';
import { useOffline } from '../lib/offline';
import { disablePush, enablePush, pushKey, pushState, readPrefs, savePrefs, testPush, type PushPrefs, type PushState } from '../lib/push';
import Icon from './Icon';

function Switch({ label, hint, on, disabled, onChange }: { label: string; hint: string; on: boolean; disabled: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" className="switch" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}>
      <span><b>{label}</b><small>{hint}</small></span><i aria-hidden="true" />
    </button>
  );
}

type Couple = { initials: string[]; totals: string; onTastes: () => void };

/** Paramètres : vous deux, notifications de ce téléphone, et ce que chacun veut recevoir. */
export default function Settings({ userId, partnerName, couple, onClose }: { userId: string; partnerName: string; couple?: Couple; onClose: () => void }) {
  const offline = useOffline();
  const [state, setState] = useState<PushState | null>(null);
  const [prefs, setPrefs] = useState<PushPrefs | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { pushState(userId).then(setState, () => setState('unsupported')); }, [userId]);
  useEffect(() => {
    if (offline) return;
    if (state === 'off') pushKey().then(() => { setReady(true); setErr(null); }, () => setErr('Notifications indisponibles pour le moment, réessaie plus tard.'));
    if (state === 'on') readPrefs(userId).then(setPrefs, () => setErr('Tes choix sont illisibles pour le moment, réessaie plus tard.'));
  }, [state, offline, userId]);

  const run = async (f: () => Promise<void>, failed: string) => {
    setBusy(true); setErr(null); setMsg(null);
    try { await f(); } catch { setErr(failed); }
    setBusy(false);
  };
  const toggle = (on: boolean) => run(async () => {
    if (on) setState(await enablePush(userId)); else { await disablePush(); setState('off'); }
  }, 'Changement impossible, réessaie.');
  const choose = (k: keyof PushPrefs) => (v: boolean) => {
    if (!prefs) return;
    const next = { ...prefs, [k]: v };
    setPrefs(next); // réponse immédiate, annulée si l'enregistrement échoue
    run(async () => { try { await savePrefs(userId, next); } catch (e) { setPrefs(prefs); throw e; } }, 'Choix non enregistré, réessaie.');
  };
  const test = () => run(async () => {
    if (!(await testPush())) throw new Error();
    setMsg('Envoyé : il arrive dans quelques secondes.');
  }, 'Essai impossible. Attends 15 secondes et réessaie.');

  return (
    <div className="search-screen" role="dialog" aria-label="Paramètres">
      <header style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button className="icon-btn" onClick={onClose} aria-label="Fermer les paramètres"><Icon name="back" /></button>
        <h1 className="h1" style={{ margin: 0, fontSize: 30 }}>Paramètres</h1>
      </header>

      {couple && (
        <>
          <p className="mono" style={{ margin: '12px 0 0' }}>Vous deux</p>
          <section className="whole in-sheet couple">
            <div>
              <span role="img" aria-label="Vous deux">{couple.initials.map((l, i) => <i key={i} className={'avatar sm' + (i ? ' partner' : '')}>{l}</i>)}</span>
              <p>{couple.totals || 'Votre premier voyage vous attend'}</p>
            </div>
            <button disabled={offline} onClick={couple.onTastes}><Icon name="heart" /><span>Nos goûts</span><Icon name="next" size={16} /></button>
          </section>
        </>
      )}
      <p className="mono" style={{ margin: '12px 0 0' }}>Notifications</p>
      {(state === 'on' || state === 'off') && (
        <div className="switches">
          <Switch label="Sur ce téléphone" hint={state === 'on' ? 'Activées, même app fermée' : 'Désactivées'} on={state === 'on'} disabled={busy || offline || (state === 'off' && !ready)} onChange={toggle} />
        </div>
      )}
      {state === 'install' && (
        <div className="card" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <b>Installe d’abord l’app</b>
          <ol className="steps">
            <li>Dans Safari, touche <b>Partager</b>, puis <b>Sur l’écran d’accueil</b>.</li>
            <li>Ouvre TripIsland depuis sa nouvelle icône.</li>
            <li>Reviens dans Paramètres pour activer les notifications.</li>
          </ol>
        </div>
      )}
      {state === 'unsupported' && <p className="err">Ce navigateur ne reçoit pas les notifications. Sur iPhone, il faut iOS 16.4 ou plus récent.</p>}
      {state === 'denied' && <p className="err">Les notifications sont refusées. Autorise-les dans les réglages du téléphone : Notifications, puis TripIsland.</p>}

      {state === 'on' && prefs && (
        <>
          <p className="mono" style={{ margin: '12px 0 0' }}>Me prévenir pour</p>
          <div className="switches">
            <Switch label="Ce qui manque" hint="Logements, réservations, jours vides" on={prefs.reminders} disabled={busy || offline} onChange={choose('reminders')} />
            <Switch label="Messages" hint={`Quand ${partnerName} t’écrit`} on={prefs.messages} disabled={busy || offline} onChange={choose('messages')} />
            <Switch label="Matchs" hint="Quand vous dites oui tous les deux" on={prefs.matches} disabled={busy || offline} onChange={choose('matches')} />
            <Switch label="Tampons" hint={`Quand ${partnerName} coche une activité`} on={prefs.stamps} disabled={busy || offline} onChange={choose('stamps')} />
            <Switch label="Dépenses" hint={`Quand ${partnerName} en note une`} on={prefs.expenses} disabled={busy || offline} onChange={choose('expenses')} />
            <Switch label="Le voyage" hint="Compte à rebours et arrivée dans une ville" on={prefs.journey} disabled={busy || offline} onChange={choose('journey')} />
          </div>
          <p className="sub" style={{ margin: 0, fontSize: 13 }}>Les rappels arrivent vers 18 h, une fois par semaine au plus, puis plus souvent à l’approche du départ. S’il ne manque rien, tu ne reçois rien. Tampons et dépenses : une notification toutes les quatre heures au plus.</p>
          <button className="btn" disabled={busy || offline} onClick={test}>M’envoyer un essai</button>
        </>
      )}
      {msg && <p className="sub" role="status" style={{ margin: 0 }}>{msg}</p>}
      {offline && <p className="sub" style={{ margin: 0 }}>Il faut du réseau pour changer ces réglages.</p>}
      {err && <p className="err" role="alert">{err}</p>}

      {state === 'on' && (
        <div className="card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
          <b>Elles arrivent en retard ?</b>
          <p className="sub" style={{ margin: 0, fontSize: 14 }}>L’iPhone les range peut-être dans son résumé programmé. Ouvre Réglages, Notifications, Résumé programmé, puis retire TripIsland de la liste.</p>
        </div>
      )}
      <p className="mono" style={{ textAlign: 'center', margin: '12px 0 0' }}>Version {__APP_VERSION__}</p>
    </div>
  );
}
