import { useOffline } from '../lib/offline';

/** Prévient que l'écran vient de la copie du téléphone, et de quand elle date. */
export default function OfflineBar({ at }: { at: string | null }) {
  if (!useOffline()) return null;
  const d = at ? new Date(at) : null;
  return (
    <p className="offline-bar" role="status">
      <i aria-hidden="true" />
      <span><b>Pas de réseau.</b> {d
        ? `Programme du ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}, en lecture seule.`
        : 'Rien n’est encore enregistré sur ce téléphone.'}</span>
    </p>
  );
}
