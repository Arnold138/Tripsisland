import exifr from 'exifr';

type Place = { lat: number | null; lon: number | null };

/** Lit la date et le lieu GPS d'une photo (les balises GPS doivent être demandées explicitement). L'heure est celle du lieu de la photo, ou du voyage sans GPS. */
export async function readMeta(f: Blob | ArrayBuffer | Uint8Array, trip?: Place): Promise<{ lat: number | null; lon: number | null; taken_at: string | null }> {
  const m = await exifr.parse(f as Blob, { gps: true, pick: ['DateTimeOriginal', 'GPSLatitude', 'GPSLatitudeRef', 'GPSLongitude', 'GPSLongitudeRef'] }).catch(() => null);
  const ok = typeof m?.latitude === 'number' && typeof m?.longitude === 'number' && !(m.latitude === 0 && m.longitude === 0);
  const place = { lat: ok ? (m.latitude as number) : null, lon: ok ? (m.longitude as number) : null };
  let taken_at: string | null = null;
  if (m?.DateTimeOriginal instanceof Date && !Number.isNaN(+m.DateTimeOriginal)) {
    const { wallToInstant, zoneOf } = await import('./zone');
    taken_at = wallToInstant(m.DateTimeOriginal, zoneOf(place, trip)).toISOString();
  }
  return { ...place, taken_at };
}
