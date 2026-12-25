import type { Activity, Booking } from './supabase';

type Noted = { booking?: Booking | null; notes?: string | null };

const low = (s: string) => s.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu, '');

/** État de réservation : le choix fait à la main d'abord, sinon ce que disent les notes. */
export function bookingState(a: Noted): Booking {
  if (a.booking) return a.booking;
  const n = low(a.notes ?? '');
  if (/\b(pas|non) (encore )?reservee?s?\b/.test(n)) return 'todo';
  if (/^reservee?s?\b|\breservee?s? (sur|via|chez|aupres)\b/.test(n)) return 'booked';
  if (/\breserver\b|^billets? ?:/.test(n)) return 'todo';
  return 'none';
}

type Row = Pick<Activity, 'day' | 'time' | 'done' | 'notes' | 'booking' | 'booking_opens_at'>;

/** Range les activités : à réserver maintenant, ventes pas encore ouvertes, déjà réservées. */
export function bookingGroups<T extends Row>(acts: T[], now = new Date()): { open: T[]; soon: T[]; booked: T[] } {
  const when = (a: T) => (a.day ?? '9999') + (a.time ?? '99:99');
  const byDay = (a: T, b: T) => when(a).localeCompare(when(b));
  const opens = (a: T) => (a.booking_opens_at ? new Date(a.booking_opens_at).getTime() : 0);
  const todo = acts.filter((a) => !a.done && bookingState(a) === 'todo');
  return {
    open: todo.filter((a) => opens(a) <= now.getTime()).sort(byDay),
    soon: todo.filter((a) => opens(a) > now.getTime()).sort((a, b) => opens(a) - opens(b)),
    booked: acts.filter((a) => bookingState(a) === 'booked').sort(byDay)
  };
}

/** Date et heure courtes, dans le fuseau du téléphone : « 10 janv. à 02:00 ». */
export const fmtOpening = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
};

/** Champ « datetime-local » (heure du téléphone) ⇄ instant enregistré en base. */
export function toLocalInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export const fromLocalInput = (v: string): string | null => (v ? new Date(v).toISOString() : null);

/** Adresse web sûre à ouvrir (http ou https), « https:// » ajouté si besoin. */
export function cleanUrl(s: string): string | null {
  const t = s.trim();
  if (!t || /\s/.test(t)) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : 'https://' + t);
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : null;
  } catch { return null; }
}
