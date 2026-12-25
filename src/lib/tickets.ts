import { supabase, type Activity, type Ticket } from './supabase';

const KEEP = ['image/jpeg', 'image/png', 'image/webp'];
const MAX = 10 * 1024 * 1024;
export const isPdf = (t: { mime: string }) => t.mime === 'application/pdf';

/** Un billet doit rester lisible par un scanner : on n'y touche que s'il est trop lourd ou dans un autre format (HEIC). */
async function prepare(file: File): Promise<Blob> {
  if (file.type === 'application/pdf' || (KEEP.includes(file.type) && file.size <= 3 * 1024 * 1024)) return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('conversion'))), 'image/jpeg', 0.9));
}

/** Envoie un billet dans le stockage privé. Renvoie un message d'erreur, ou null si tout va bien. */
export async function addTicket(a: Pick<Activity, 'id' | 'trip_id'>, file: File): Promise<string | null> {
  let blob: Blob;
  try { blob = await prepare(file); } catch { return 'Fichier illisible : choisis une image ou un PDF.'; }
  if (blob.size > MAX) return 'Fichier trop lourd : 10 Mo au maximum.';
  const ext = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/webp': 'webp' }[blob.type] ?? 'jpg';
  const path = `${a.trip_id}/${crypto.randomUUID()}.${ext}`;
  const store = supabase.storage.from('tickets');
  const up = await store.upload(path, blob, { contentType: blob.type });
  if (up.error) return 'Envoi impossible, réessaie.';
  const { error } = await supabase.from('tickets').insert({ trip_id: a.trip_id, activity_id: a.id, path, name: file.name || 'Billet', mime: blob.type });
  if (!error) return null;
  await store.remove([path]);
  return 'Enregistrement impossible, réessaie.';
}

export async function removeTicket(t: Ticket): Promise<string | null> {
  const { error } = await supabase.from('tickets').delete().eq('id', t.id);
  if (error) return 'Suppression impossible, réessaie.';
  await supabase.storage.from('tickets').remove([t.path]);
  return null;
}

/** Adresse temporaire (1 h) : le stockage est privé, seuls les deux membres peuvent la demander. */
export async function ticketUrl(t: Ticket): Promise<string | null> {
  const { data } = await supabase.storage.from('tickets').createSignedUrl(t.path, 3600);
  return data?.signedUrl ?? null;
}
