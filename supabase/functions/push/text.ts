// Contenu des notifications. `tab` est l'onglet ouvert quand on touche la notification.
export type Notice = { title: string; body: string; trip: string | null; tab: 'us' | 'days' | null; day?: string | null };

const cut = (s: string, n: number) => { const c = [...s.replace(/\s+/g, ' ').trim()]; return c.length > n ? c.slice(0, n - 1).join('').trimEnd() + '…' : c.join(''); };
const dayLabel = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

export const messageNotice = (from: string | null, body: string, trip: string): Notice =>
  ({ title: cut((from ?? '').trim().split(/\s+/)[0] || 'Nouveau message', 40), body: cut(body, 200), trip, tab: 'us' });

export const matchNotice = (idea: { title: string; day: string | null }, trip: string): Notice =>
  ({ title: 'C’est un match', body: `${cut(idea.title, 100)} : vous avez dit oui tous les deux. Ajouté ${idea.day ? 'au ' + dayLabel(idea.day) : 'dans « À placer »'}.`, trip, tab: 'days', day: idea.day });

export const testNotice = (): Notice => ({ title: 'TripIsland', body: 'Les notifications marchent sur ce téléphone.', trip: null, tab: null });
