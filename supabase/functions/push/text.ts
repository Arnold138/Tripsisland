// Contenu des notifications. `tab` est l'onglet ouvert quand on touche la notification.
import type { Arrival } from './journey.ts';
import type { Missing } from './missing.ts';

export type Notice = { title: string; body: string; trip: string | null; tab: 'us' | 'days' | 'stamps' | 'expenses' | 'line' | null; day?: string | null };

const cut = (s: string, n: number) => { const c = [...s.replace(/\s+/g, ' ').trim()]; return c.length > n ? c.slice(0, n - 1).join('').trimEnd() + '…' : c.join(''); };
const dayLabel = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

const first = (name: string | null) => cut((name ?? '').trim().split(/\s+/)[0] || '', 40);

export const messageNotice = (from: string | null, body: string, trip: string): Notice =>
  ({ title: first(from) || 'Nouveau message', body: cut(body, 200), trip, tab: 'us' });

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

export const stampNotice = (from: string | null, a: { title: string }, trip: string): Notice =>
  ({ title: 'Nouveau tampon dans le carnet', body: `${cut(a.title, 100)}, c’est fait${first(from) ? ` (coché par ${first(from)})` : ''}.`, trip, tab: 'stamps' });

const yen = (n: number) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u202f')} ¥`;
/** `to` = la personne prévenue ; l'autre membre du couple vient de noter la dépense. */
export function expenseNotice(from: string | null, e: { kind: string; title: string; amount: number; paid_by: string; for_user: string | null; day: string }, to: string, trip: string): Notice {
  const who = first(from) || 'Ton binôme', mine = e.paid_by === to;
  const base = { trip, tab: 'expenses' as const, day: e.day };
  if (e.kind === 'refund') return { ...base, title: `Remboursement : ${yen(e.amount)}`, body: mine ? `${who} a noté que tu as remboursé cette somme.` : `${who} t’a remboursé.` };
  const share = !e.for_user ? 'à partager moitié-moitié' : e.for_user === to ? 'pour toi' : `pour ${who}`;
  return { ...base, title: `${cut(e.title, 60)} : ${yen(e.amount)}`, body: `Payé par ${mine ? 'toi' : who}, ${share}. Touche pour voir le ticket du jour.` };
}

export const countdownNotice = (trip: { id: string; title: string; start_date: string }, day: string): Notice | null => {
  const n = Math.round((Date.parse(trip.start_date) - Date.parse(day)) / 864e5);
  return n < 1 ? null : { title: n === 1 ? `${cut(trip.title, 30)} : c’est demain` : `${cut(trip.title, 30)} : plus que ${n} jours`, body: `Départ ${dayLabel(trip.start_date)}. La ligne du voyage vous attend.`, trip: trip.id, tab: 'line' };
};

/** Une seule notification par arrivée : au plus deux points, et elle ouvre le premier jour concerné. */
export function arrivalNotice(a: Arrival, trip: string): Notice {
  const points: string[] = [];
  if (a.toBook.length) points.push(a.toBook.length === 1 ? `À réserver : ${cut(a.toBook[0].title, 70)}` : `${a.toBook.length} activités pas encore réservées, dont ${cut(a.toBook[0].title, 60)}`);
  if (a.free.length) points.push((a.free.length === 1 ? `Rien de prévu ${dayLabel(a.free[0])}` : `${a.free.length} jours encore libres`) + (a.ideas ? `, et ${a.ideas === 1 ? 'une idée vous attend' : a.ideas + ' idées vous attendent'} dans Match` : ''));
  const ready = a.planned ? `Tout est prêt : ${a.planned === 1 ? 'une sortie prévue' : a.planned + ' sorties prévues'} en ${a.days.length} jours` : 'Profitez bien';
  const day = [a.toBook[0]?.day, a.free[0]].filter(Boolean).sort()[0];
  return { title: `Vous voilà à ${cut(a.city, 40)}`, body: (points.join('. ') || ready) + '.', trip, ...(day ? { tab: 'days', day } : { tab: 'line' }) };
}
