import { supabase, type Photo } from './supabase';

export type AlbumPhoto = Photo & { url?: string };

/** Photos d'un voyage, de la plus ancienne à la plus récente, avec un lien privé valable 1 h. */
export async function fetchPhotos(tripId: string): Promise<AlbumPhoto[]> {
  const { data, error } = await supabase.from('photos').select('*').eq('trip_id', tripId).order('taken_at', { ascending: true, nullsFirst: false });
  if (error) throw error;
  const list = (data ?? []) as Photo[];
  if (!list.length) return [];
  const { data: urls } = await supabase.storage.from('photos').createSignedUrls(list.map((p) => p.path), 3600);
  return list.map((p, i) => ({ ...p, url: urls?.[i]?.signedUrl ?? undefined }));
}
