import { useCallback, useEffect, useRef, useState } from 'react';
import type { Here } from './food';

const KEY = 'tripisland:position'; // « 1 » : ce téléphone a déjà dit oui
const EVERY = 120_000, OLD = 15 * 60_000;

const agreed = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const remember = (yes: boolean) => { try { if (yes) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* stockage indisponible */ } };

export type HereState = { here: Here | null; /** Il faut toucher « Activer ». */ ask: boolean; busy: boolean; err: string | null; enable: () => void };

/**
 * Où est ce téléphone, relu à l'ouverture, au retour dans l'app et toutes les deux minutes.
 * La position reste sur le téléphone. La première demande attend un appui, pour que la question d'iOS soit comprise.
 */
export function useHere(): HereState {
  const [here, setHere] = useState<(Here & { at: number }) | null>(null);
  const [ask, setAsk] = useState(() => !agreed());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const alive = useRef(true);
  const running = useRef(false);

  const locate = useCallback((asked: boolean) => {
    if (running.current) return;
    if (!navigator.geolocation) { if (asked) setErr('Position indisponible sur ce téléphone.'); return; }
    running.current = true;
    if (asked) { setBusy(true); setErr(null); }
    const end = () => { running.current = false; if (alive.current) setBusy(false); return alive.current; };
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        remember(true);
        if (!end()) return;
        setAsk(false); setErr(null);
        setHere({ lat: c.latitude, lon: c.longitude, accuracy: c.accuracy, at: Date.now() });
      },
      (e) => {
        const denied = e.code === 1;
        if (denied) remember(false);
        if (!end()) return;
        if (denied) { setAsk(true); setHere(null); } else setHere((p) => (p && Date.now() - p.at < OLD ? p : null)); // trop vieille : on a pu changer de quartier
        if (asked) setErr(denied ? 'Position refusée. Autorise-la dans les réglages de l’iPhone, puis réessaie.' : 'Position introuvable pour le moment, réessaie dehors.');
      },
      { timeout: 15_000, maximumAge: 60_000, enableHighAccuracy: false }
    );
  }, []);

  useEffect(() => {
    alive.current = true;
    const auto = () => { if (document.visibilityState === 'visible' && agreed()) locate(false); };
    auto();
    document.addEventListener('visibilitychange', auto);
    const t = setInterval(auto, EVERY);
    return () => { alive.current = false; document.removeEventListener('visibilitychange', auto); clearInterval(t); };
  }, [locate]);

  return { here, ask, busy, err, enable: useCallback(() => locate(true), [locate]) };
}
