import { miniPath } from './album';
import { readMeta, shrink } from './photo';
import { supabase } from './supabase';

type Place = { lat: number | null; lon: number | null };
export type ImportResult = { added: number; already: number; gps: number; unreadable: number; /** Pas envoyées : à réessayer. */ failed: File[] };

const SENDING = 3; // envois en même temps ; la réduction, elle, se fait une photo à la fois
const TIMEOUT = 60_000;

let running = 0;
/** Vrai pendant un ajout : une mise à jour de l'app la rechargerait et couperait l'envoi. */
export const importing = () => running > 0;

/** Même photo, même nom : la choisir deux fois ne l'ajoute pas deux fois. */
export async function photoPath(tripId: string, data: ArrayBuffer): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return `${tripId}/${Array.from(h.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('')}.jpg`;
}

const timed = <T,>(p: PromiseLike<T>): Promise<T> => {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new Error('trop long')), TIMEOUT); })]).finally(() => clearTimeout(t));
};

async function put(path: string, blob: Blob): Promise<void> {
  const { error } = await timed(supabase.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' }));
  // Déjà envoyée lors d'un ajout interrompu : il ne manque que la suite.
  if (error && !/already exists|duplicate/i.test(error.message)) throw error;
}

/** Réduit et envoie des photos, quel que soit leur nombre. Une photo en échec n'arrête pas les autres. */
export async function importPhotos(tripId: string, place: Place, files: File[], onStep: (done: number) => void): Promise<ImportResult> {
  const out: ImportResult = { added: 0, already: 0, gps: 0, unreadable: 0, failed: [] };
  let done = 0;
  const sending = new Set<Promise<void>>();
  let lock: { release: () => Promise<void> } | undefined;
  running++;
  try {
    // L'écran reste allumé : verrouillé, l'iPhone met l'envoi en pause.
    lock = await (navigator as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').catch(() => undefined);
    const { data: rows, error } = await supabase.from('photos').select('path').eq('trip_id', tripId);
    if (error) return { ...out, failed: files };
    const known = new Set((rows ?? []).map((r) => r.path as string));

    for (const f of files) {
      while (sending.size >= SENDING) await Promise.race(sending);
      let path: string, meta: Awaited<ReturnType<typeof readMeta>>, small: Awaited<ReturnType<typeof shrink>>;
      try {
        const data = await f.arrayBuffer();
        path = await photoPath(tripId, data);
        if (known.has(path)) { out.already++; onStep(++done); continue; }
        known.add(path);
        meta = await readMeta(data, place);
        small = await shrink(f);
      } catch { out.unreadable++; onStep(++done); continue; }
      const send = (async () => {
        try {
          await Promise.all([put(path, small.photo), put(miniPath(path), small.mini)]);
          const { error } = await timed(supabase.from('photos').insert({ trip_id: tripId, path, ...meta }));
          if (error) throw error;
          out.added++;
          if (meta.lat != null) out.gps++;
        } catch { out.failed.push(f); }
        onStep(++done);
      })();
      sending.add(send);
      send.finally(() => sending.delete(send));
    }
    await Promise.all(sending);
    return out;
  } finally { running--; lock?.release().catch(() => {}); }
}

const n = (k: number, one: string, many: string) => `${k} ${k > 1 ? many : one}`;

/** Bilan honnête : seules les photos vraiment enregistrées sont comptées. */
export function importSummary(r: ImportResult): string {
  const s = [
    r.added && n(r.added, 'photo ajoutée', 'photos ajoutées') + (r.gps ? `, ${r.gps} avec le lieu` : ', sans lieu'),
    r.already && n(r.already, 'déjà dans l’album', 'déjà dans l’album'),
    r.unreadable && n(r.unreadable, 'illisible', 'illisibles'),
    r.failed.length && n(r.failed.length, 'photo n’est pas partie', 'photos ne sont pas parties')
  ].filter(Boolean).join(' · ');
  return s ? s + '.' : '';
}
