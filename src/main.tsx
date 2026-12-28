import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { importing } from './lib/importer';

// Mise à jour automatique : l'iPhone vérifie une nouvelle version à chaque retour dans l'app et chaque minute.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    // Une mise à jour recharge l'app : jamais pendant un envoi de photos.
    const check = () => { if (!importing()) reg.update(); };
    setInterval(check, 60_000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  }
});

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
