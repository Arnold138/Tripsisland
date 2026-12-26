import { useSyncExternalStore } from 'react';

// Mode sombre, propre à chaque téléphone. index.html l'applique avant le premier affichage.
const KEY = 'tripisland-theme';
const watchers = new Set<() => void>();

export const isDark = (): boolean => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark';

function apply(dark: boolean): void {
  if (dark) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0E0E0E' : '#F4F3EF');
  try { localStorage.setItem(KEY, dark ? 'dark' : 'light'); } catch { /* stockage indisponible : valable jusqu'à la fermeture */ }
  watchers.forEach((f) => f());
}

/** Change de mode. Avec un point de départ, la nuit s'étend en cercle depuis ce point. */
export function setDark(dark: boolean, from?: { x: number; y: number }): void {
  if (dark === isDark()) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!from || calm || !document.startViewTransition) { apply(dark); return; }
  const r = Math.hypot(Math.max(from.x, innerWidth - from.x), Math.max(from.y, innerHeight - from.y));
  document.startViewTransition(() => apply(dark)).ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0 at ${from.x}px ${from.y}px)`, `circle(${r}px at ${from.x}px ${from.y}px)`] },
      { duration: 450, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' }
    );
  }).catch(() => { /* animation sautée : le mode est déjà changé */ });
}

export function useDark(): boolean {
  return useSyncExternalStore((f) => { watchers.add(f); return () => { watchers.delete(f); }; }, isDark);
}
