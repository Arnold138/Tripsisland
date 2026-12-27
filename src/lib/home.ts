import { daysUntil } from './logic';
import type { Trip } from './supabase';

/** Range les voyages pour l'accueil : un seul en grand, les autres sur une ligne. */
export function homeTrips(trips: Trip[], today: string): { next: Trip | null; later: Trip[]; past: Trip[] } {
  const over = (t: Trip) => t.status === 'past' || (!!t.end_date && t.end_date < today);
  const coming = trips.filter((t) => !over(t)).sort((a, b) => (a.start_date ?? '9999').localeCompare(b.start_date ?? '9999'));
  const past = trips.filter(over).sort((a, b) => (b.start_date ?? '').localeCompare(a.start_date ?? ''));
  return { next: coming[0] ?? null, later: coming.slice(1), past };
}

/** « Dans 57 jours », « Demain », « En cours ». */
export function countdown(start: string | null, now = new Date()): string {
  if (!start) return 'Date à choisir';
  const n = daysUntil(start, now);
  return n > 1 ? `Dans ${n} jours` : n === 1 ? 'Demain' : 'En cours';
}

const fmt = (d: string, year: boolean) =>
  new Date(d + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' as const } : {}) });

/** « 22 févr. → 11 mars 2027 » : l'année n'est écrite deux fois que si elle change. */
export function dateRange(start: string | null, end: string | null): string {
  if (!start) return end ? fmt(end, true) : '';
  if (!end) return fmt(start, true);
  return `${fmt(start, start.slice(0, 4) !== end.slice(0, 4))} → ${fmt(end, true)}`;
}

const many = (n: number, one: string, more: string) => `${n} ${n > 1 ? more : one}`;

/** « 2 pays, 206 jours, 1 photo ». */
export function totals(trips: Trip[], photos: number): string {
  const days = trips.reduce((n, t) => n + (t.start_date && t.end_date ? Math.round((+new Date(t.end_date) - +new Date(t.start_date)) / 864e5) + 1 : 0), 0);
  return [`${new Set(trips.map((t) => t.title)).size} pays`, many(days, 'jour', 'jours'), many(photos, 'photo', 'photos')].join(', ');
}
