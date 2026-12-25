import { useEffect, useState, useSyncExternalStore } from 'react';
import { localDay } from './logic';

/* ---------- Copie du programme gardée sur le téléphone ---------- */

const PREFIX = 'tripisland:copie:v1:';
export type Snapshot<T> = { at: string; data: T };

/** Copie locale d'un utilisateur : « ile », « voyages » ou « voyage:<id> ». */
export function readSnapshot<T>(userId: string, name: string): Snapshot<T> | null {
  try { return JSON.parse(localStorage.getItem(PREFIX + userId + ':' + name) ?? 'null') as Snapshot<T> | null; } catch { return null; }
}
export function writeSnapshot<T>(userId: string, name: string, data: T): string {
  const at = new Date().toISOString();
  try { localStorage.setItem(PREFIX + userId + ':' + name, JSON.stringify({ at, data })); } catch { /* stockage plein : l'ancienne copie reste */ }
  return at;
}
/** Efface les copies : toutes, ou seulement celles que `keep` refuse. */
export function clearSnapshots(keep: (key: string) => boolean = () => false): void {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX) && !keep(k.slice(PREFIX.length))) localStorage.removeItem(k); } catch { /* stockage indisponible */ }
}

/* ---------- État du réseau ---------- */

let offline = typeof navigator !== 'undefined' && navigator.onLine === false;
const watchers = new Set<() => void>();
const refreshers = new Set<() => void>();

/** Demande à l'écran affiché de relire ses données. */
export const refreshAll = () => refreshers.forEach((f) => f());

function setOffline(v: boolean) {
  if (offline === v) return;
  offline = v;
  watchers.forEach((f) => f());
  if (!v) refreshAll(); // le réseau revient : on rattrape ce qui a changé
}

const SLOW = 8000;
const isDown = (status: number) => status === 502 || status === 503 || status === 504 || status >= 520;

/**
 * fetch qui observe le réseau. `navigator.onLine` ne suffit pas : un wifi sans internet se dit « en ligne ».
 * Seules la base et la connexion comptent, pas les fonctions IA ni les photos, plus lentes.
 */
export const watchedFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (!/\/(rest|auth)\/v1\//.test(url)) return fetch(input, init);
  const slow = setTimeout(() => setOffline(true), SLOW);
  try {
    const r = await fetch(input, init);
    setOffline(isDown(r.status));
    return r;
  } catch (e) {
    if ((e as Error)?.name !== 'AbortError') setOffline(true);
    throw e;
  } finally { clearTimeout(slow); }
};

if (typeof window !== 'undefined') {
  window.addEventListener('offline', () => setOffline(true));
  window.addEventListener('online', refreshAll); // « en ligne » n'est affiché qu'après une vraie réponse
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshAll(); });
  setInterval(() => { if (offline && document.visibilityState === 'visible') refreshAll(); }, 20_000);
}

export const useOffline = () => useSyncExternalStore((f) => { watchers.add(f); return () => { watchers.delete(f); }; }, () => offline);

/** Relance `load` au retour du réseau et au retour dans l'app. */
export function useRefresh(load: () => void): void {
  useEffect(() => { refreshers.add(load); return () => { refreshers.delete(load); }; }, [load]);
}

/** Jour en cours sur le téléphone, tenu à jour si l'app reste ouverte après minuit. */
export function useToday(): string {
  const [today, setToday] = useState(() => localDay());
  useEffect(() => {
    const tick = () => setToday(localDay());
    const t = setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return today;
}
