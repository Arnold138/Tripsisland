import type { Activity } from './supabase';
import { bookingState, fmtOpening } from './booking';
import { byTime } from './logic';
import { dayView } from './now';

type Step = Pick<Activity, 'id' | 'time' | 'done' | 'tag' | 'title'>;

/** L'étape à ouvrir en grand dans un jour, et pourquoi elle. Un jour passé n'en a pas. */
export function openStep<T extends Step>(list: T[], day: string, today: string, min: number): { a: T; label: string } | null {
  if (day < today) return null;
  if (day > today) {
    const a = byTime(list).find((x) => !x.done);
    return a ? { a, label: list.some((x) => x.done) ? 'Ensuite' : 'Pour commencer' } : null;
  }
  const { current, next, free } = dayView(list, min);
  if (current) return { a: current, label: 'En ce moment' };
  if (next) return { a: next, label: 'Prochaine étape' };
  return free[0] ? { a: free[0], label: 'Quand vous voulez' } : null;
}

export type Signal = { text: string; tone: 'alert' | 'ok' };
type Marked = Pick<Activity, 'done' | 'notes' | 'booking' | 'crowd'> & Partial<Pick<Activity, 'booking_opens_at'>>;

/** Le seul mot à montrer sur une ligne : ce qui bloque d'abord, puis ce qui aide. Le reste est dans la fiche. */
export function rowSignal(a: Marked, tickets = 0, now = new Date()): Signal | null {
  if (a.done) return null;
  const booking = bookingState(a);
  if (booking === 'todo') {
    const opens = a.booking_opens_at;
    return { text: opens && new Date(opens) > now ? `Ventes le ${fmtOpening(opens)}` : 'À réserver', tone: 'alert' };
  }
  const crowd = a.crowd as { level?: number; label?: string } | null | undefined;
  if (crowd?.label && (crowd.level ?? 0) >= 4) return { text: `Affluence : ${crowd.label.toLocaleLowerCase('fr')}`, tone: 'alert' };
  if (tickets > 0) return { text: tickets > 1 ? `${tickets} billets` : 'Billet prêt', tone: 'ok' };
  return booking === 'booked' ? { text: 'Réservé', tone: 'ok' } : null;
}
