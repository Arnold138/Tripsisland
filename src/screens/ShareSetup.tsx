import { useState } from 'react';
import { FUNCTIONS_URL, supabase } from '../lib/supabase';

const ENDPOINT = `${FUNCTIONS_URL}/from-link`;

function Copy({ label, value }: { label: string; value: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="copy">
      <span><small className="mono">{label}</small><code>{value}</code></span>
      <button type="button" className="pill sm-pill" onClick={async () => { try { await navigator.clipboard.writeText(value); setOk(true); } catch { setOk(false); } }}>{ok ? 'Copié' : 'Copier'}</button>
    </div>
  );
}

/** Installation du raccourci iPhone : une app web ne peut pas s'inscrire elle-même dans le menu Partager. */
export default function ShareSetup({ onClose }: { onClose: () => void }) {
  const [key, setKey] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true); setErr(null);
    const { data, error } = await supabase.rpc('create_share_key');
    setBusy(false);
    if (error || typeof data !== 'string') setErr('Clé impossible à créer, réessaie.'); else setKey(data);
  };
  return (
    <>
      <div className="sheet-back" onClick={onClose} />
      <div className="sheet" role="dialog" aria-label="Installer le raccourci Partager">
        <p className="mono" style={{ margin: 0 }}>iPhone · une seule fois</p>
        <h2>TripIsland dans le menu Partager</h2>
        <p className="sub" style={{ margin: 0 }}>Un raccourci envoie un lien ou une capture à TripIsland, sans ouvrir l’app. Chacun installe le sien.</p>
        {!key ? (
          <>
            <button className="btn" onClick={create} disabled={busy}>{busy ? 'Création…' : 'Créer ma clé'}</button>
            <p className="sub" style={{ margin: 0, fontSize: 13 }}>Une nouvelle clé remplace l’ancienne : le raccourci déjà installé devra être mis à jour.</p>
          </>
        ) : (
          <>
            <Copy label="Adresse" value={ENDPOINT} />
            <Copy label="Ta clé (secrète)" value={key} />
            <p className="sub" style={{ margin: 0, fontSize: 13 }}>Cette clé ne sera plus affichée après la fermeture.</p>
            <ol className="steps">
              <li>Ouvre l’app <b>Raccourcis</b>, touche <b>+</b> et nomme le raccourci <b>Ajouter à TripIsland</b>.</li>
              <li>Dans ses détails <b>(i)</b>, active <b>Afficher dans la feuille de partage</b>.</li>
              <li>Ajoute l’action <b>Obtenir le contenu de l’URL</b> et colle l’adresse.</li>
              <li>Déplie l’action : méthode <b>POST</b>, corps de la requête <b>Formulaire</b>.</li>
              <li>Ajoute un champ Texte <b>cle</b> et colle ta clé.</li>
              <li>Ajoute un champ Texte <b>texte</b>, avec la variable <b>Entrée de raccourci</b>.</li>
              <li>Ajoute un champ Fichier <b>fichier</b>, avec la même variable <b>Entrée de raccourci</b>.</li>
              <li>Termine par l’action <b>Afficher la notification</b>, avec <b>Contenu de l’URL</b>.</li>
            </ol>
            <p className="sub" style={{ margin: 0 }}>Ensuite : Partager, puis <b>Ajouter à TripIsland</b>. Tu valides le lieu dans « À placer ».</p>
          </>
        )}
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn ghost" onClick={onClose}>Fermer</button>
      </div>
    </>
  );
}
