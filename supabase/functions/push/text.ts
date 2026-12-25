// Contenu des notifications. `tab` est l'onglet ouvert quand on touche la notification.
import type { Missing } from './missing.ts';

export type Notice = { title: string; body: string; trip: string | null; tab: 'us' | 'days' | null; day?: string | null };

const cut = (s: string, n: number) => { const c = [...s.replace(/\s+/g, ' ').trim()]; return c.length > n ? c.slice(0, n - 1).join('').trimEnd() + '…' : c.join(''); };
const dayLabel = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

export const messageNotice = (from: string | null, body: string, trip: string): Notice =>
  ({ title: cut((from ?? '').trim().split(/\s+/)[0] || 'Nouveau message', 40), body: cut(body, 200), trip, tab: 'us' });

export const matchNotice = (idea: { title: string; day: string | null }, trip: string): Notice =>
  ({ title: 'C’est un match', body: `${cut(idea.title, 100)} : vous avez dit oui tous les deux. Ajouté ${idea.day ? 'au ' + dayLabel(idea.day) : 'dans « À placer »'}.`, trip, tab: 'days', day: idea.day });

/** Trois points au plus ; toucher la notification ouvre le premier jour concerné. */
export function reminderNotice(trip: { id: string; title: string }, missing: Missing[]): Notice | null {
  if (!missing.length) return null;
  const opening = missing.filter((m) => m.kind === 'opening');
  const list = opening.length ? opening : missing;
  const rest = list.length - 3;
  return {
    title: opening.length ? 'Billets bientôt en vente' : `${cut(trip.title, 30)} : il manque ${list.length === 1 ? 'une chose' : list.length + ' choses'}`,
    body: list.slice(0, 3).map((m) => cut(m.text, 80)).join('. ') + (rest > 0 ? `. Et ${rest} autre${rest > 1 ? 's' : ''}.` : '.'),
    trip: trip.id, tab: 'days', day: list[0].day
  };
}

export const testNotice = (): Notice => ({ title: 'TripIsland', body: 'Les notifications marchent sur ce téléphone.', trip: null, tab: null });
