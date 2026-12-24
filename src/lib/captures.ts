import { supabase, type Activity, type Capture, type FoundPlace } from './supabase';

const MAX_EDGE = 1600; // assez grand pour lire une légende, assez petit pour coûter peu

/** Réduit la capture et la convertit en base64 (JPEG). */
export async function imageToBase64(file: Blob): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}

/** Envoie un lien, un texte ou une capture à l'IA. Un post déjà analysé n'est pas repayé. */
export async function analyze(p: { tripId: string; text?: string; image?: Blob; captureId?: string }): Promise<{ capture?: Capture; already?: boolean; error?: string }> {
  let image: string | undefined;
  if (p.image) {
    try { image = await imageToBase64(p.image); } catch { return { error: 'Image illisible, essaie avec une capture d’écran.' }; }
  }
  const { data, error } = await supabase.functions.invoke('from-link', { body: { trip_id: p.tripId, text: p.text, image, capture_id: p.captureId } });
  if (error) {
    let m: string | null = null;
    try { m = (await (error as { context?: Response }).context?.json())?.error ?? null; } catch { /* corps illisible */ }
    return { error: m ?? 'Analyse impossible pour le moment, réessaie.' };
  }
  return { capture: data?.capture as Capture | undefined, already: !!data?.already };
}

/** L'activité créée quand on valide un lieu trouvé (toujours sans jour : « À placer »). */
export function toActivity(c: Capture, f: FoundPlace): Partial<Activity> {
  const p = f.place;
  return {
    trip_id: c.trip_id, day: null, title: p?.name || f.name, notes: f.summary || null, tag: f.tag && f.tag !== 'AUTRE' ? f.tag : null,
    city: f.city || null, source_url: c.source_url, query: f.query,
    place_id: p?.id ?? null, address: p?.address || null, lat: p?.lat ?? null, lon: p?.lon ?? null,
    geo_tried: true // Google a déjà été interrogé pour ce lieu
  };
}
