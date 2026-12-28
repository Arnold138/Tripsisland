import { supabase, type Photo } from './supabase';

/** `mini` : vignette de 360 px, ou la photo elle-même pour celles d'avant la v0.25. */
export type AlbumPhoto = Photo & { url?: string; mini?: string };

/** Vignette rangée à côté de la photo : « voyage/x.jpg » donne « voyage/mini/x.jpg ». */
export const miniPath = (path: string) => path.replace('/', '/mini/');

const HOUR = 3600, KEEP = 50 * 60_000;
const links = new Map<string, { url: string | null; until: number }>();

/**
 * Liens privés valables 1 h, gardés 50 min : un nouveau lien à chaque lecture ferait retélécharger toutes les images.
 * `null` si le fichier n'existe pas.
 */
export async function signPaths(paths: string[]): Promise<(path: string) => string | null | undefined> {
  const now = Date.now();
  const missing = [...new Set(paths)].filter((p) => !((links.get(p)?.until ?? 0) > now));
  if (missing.length) {
    const { data } = await supabase.storage.from('photos').createSignedUrls(missing, HOUR);
    data?.forEach((d, i) => links.set(missing[i], { url: d.signedUrl || null, until: now + KEEP }));
  }
  return (p) => links.get(p)?.url;
}

/** Ajoute les liens aux photos : vignette seule, ou vignette et grande photo. */
export async function withLinks(list: Photo[], full = true): Promise<AlbumPhoto[]> {
  if (!list.length) return [];
  const link = await signPaths(list.flatMap((p) => (full ? [p.path, miniPath(p.path)] : [miniPath(p.path)])));
  const old = full ? [] : list.filter((p) => !link(miniPath(p.path))).map((p) => p.path);
  if (old.length) await signPaths(old);
  return list.map((p) => { const url = link(p.path) ?? undefined; return { ...p, url, mini: link(miniPath(p.path)) ?? url }; });
}

/** Photos d'un voyage, de la plus ancienne à la plus récente, avec leurs liens. */
export async function fetchPhotos(tripId: string): Promise<AlbumPhoto[]> {
  const { data, error } = await supabase.from('photos').select('*').eq('trip_id', tripId).order('taken_at', { ascending: true, nullsFirst: false });
  if (error) throw error;
  return withLinks((data ?? []) as Photo[]);
}

/** Supprime des photos du stockage, avec leurs vignettes. */
export const removeFiles = (paths: string[]) => supabase.storage.from('photos').remove(paths.flatMap((p) => [p, miniPath(p)]));
