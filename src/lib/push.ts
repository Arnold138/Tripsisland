import { FUNCTIONS_URL, supabase } from './supabase';

/* ---------- Ouvrir le bon écran depuis une notification ---------- */

const SCREENS = ['us', 'days', 'stamps', 'expenses', 'line'] as const;
/** Un onglet, ou un écran précis : le carnet, les dépenses d'un jour, la ligne du voyage. */
export type OpenRequest = { trip: string; tab?: (typeof SCREENS)[number]; day?: string };

/** Lit une demande d'ouverture (lien ou message du service worker), en écartant tout ce qui n'a pas la forme attendue. */
export function parseOpen(trip: unknown, tab: unknown, day: unknown): OpenRequest | null {
  if (typeof trip !== 'string' || !/^[0-9a-f-]{36}$/.test(trip)) return null;
  return {
    trip, tab: SCREENS.find((x) => x === tab),
    day: typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : undefined
  };
}

let fromUrl: OpenRequest | null = null;
/** À appeler au démarrage : garde la demande du lien, puis nettoie l'adresse. */
export function rememberOpenFromUrl(): void {
  const url = new URL(location.href), q = url.searchParams;
  fromUrl = parseOpen(q.get('voyage'), q.get('onglet'), q.get('jour'));
  if (!q.has('voyage')) return;
  for (const k of ['voyage', 'onglet', 'jour']) q.delete(k);
  history.replaceState(null, '', url);
}

/** Prévient `open` pour la demande du lien, puis pour chaque notification touchée pendant que l'app est ouverte. */
export function onOpenRequest(open: (r: OpenRequest) => void): () => void {
  if (fromUrl) { open(fromUrl); fromUrl = null; }
  if (!('serviceWorker' in navigator)) return () => {};
  const f = (e: MessageEvent) => {
    if (e.data?.type !== 'tripisland:ouvrir') return;
    const r = parseOpen(e.data.trip, e.data.tab, e.data.day);
    if (r) open(r);
  };
  navigator.serviceWorker.addEventListener('message', f);
  return () => navigator.serviceWorker.removeEventListener('message', f);
}

/** L'app est ouverte : les notifications déjà reçues n'ont plus d'utilité. */
export async function clearNotifications(): Promise<void> {
  try { (await (await navigator.serviceWorker?.getRegistration())?.getNotifications())?.forEach((n) => n.close()); } catch { /* non pris en charge */ }
}

/* ---------- Abonnement de ce téléphone ---------- */

/** install = iPhone, app pas encore sur l'écran d'accueil ; denied = refusé dans les réglages. */
export type PushState = 'unsupported' | 'install' | 'denied' | 'off' | 'on';

const WANTED = 'tripisland:notifications';
const wanted = {
  get: () => { try { return localStorage.getItem(WANTED); } catch { return null; } },
  set: (userId: string | null) => { try { if (userId) localStorage.setItem(WANTED, userId); else localStorage.removeItem(WANTED); } catch { /* stockage indisponible */ } }
};

function support(): PushState | null {
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return Notification.permission === 'denied' ? 'denied' : null;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return ios && !matchMedia('(display-mode: standalone)').matches ? 'install' : 'unsupported';
}

const subscription = async () => (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null;

export async function pushState(userId: string): Promise<PushState> {
  return support() ?? (Notification.permission === 'granted' && wanted.get() === userId && (await subscription()) ? 'on' : 'off');
}

let key: Promise<string> | null = null;
/** Clé publique d'envoi, demandée d'avance : iOS exige que l'abonnement suive l'appui de très près. */
export function pushKey(): Promise<string> {
  key ??= fetch(`${FUNCTIONS_URL}/push`).then(async (r) => {
    const k = r.ok ? (await r.json()).key : null;
    if (typeof k !== 'string') throw new Error('clé absente');
    return k;
  }).catch((e) => { key = null; throw e; });
  return key;
}

async function subscribe(k: string): Promise<void> {
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k });
  const { endpoint, keys } = sub.toJSON();
  const { error } = await supabase.rpc('save_push_subscription', { p_endpoint: endpoint, p_p256dh: keys?.p256dh, p_auth: keys?.auth });
  if (error) throw new Error(error.message);
}

/** À appeler directement dans un appui. */
export async function enablePush(userId: string): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  await subscribe(await pushKey());
  wanted.set(userId);
  return 'on';
}

export async function disablePush(): Promise<void> {
  wanted.set(null);
  const sub = await subscription();
  if (!sub) return;
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe(); // même si la ligne reste, le service répondra « désabonné » et elle sera effacée
}

/** À l'ouverture : renouvelle un abonnement expiré ou remplacé par le téléphone. */
export async function keepPush(userId: string): Promise<void> {
  if (support() || Notification.permission !== 'granted' || wanted.get() !== userId) return;
  try { await subscribe(await pushKey()); } catch { /* sans réseau : on réessaiera à la prochaine ouverture */ }
}

export type PushPrefs = { messages: boolean; matches: boolean; reminders: boolean; stamps: boolean; expenses: boolean; journey: boolean };
/** Choix du compte ; sans ligne en base, tout est activé. */
export async function readPrefs(userId: string): Promise<PushPrefs> {
  const { data, error } = await supabase.from('push_prefs').select('messages,matches,reminders,stamps,expenses,journey').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as PushPrefs | null) ?? { messages: true, matches: true, reminders: true, stamps: true, expenses: true, journey: true };
}
export async function savePrefs(userId: string, p: PushPrefs): Promise<void> {
  const { error } = await supabase.from('push_prefs').upsert({ user_id: userId, ...p });
  if (error) throw new Error(error.message);
}

export async function testPush(): Promise<boolean> {
  return !(await supabase.rpc('test_push')).error;
}
