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

const MAX = 960, MINI = 360;

function draw(img: HTMLImageElement, max: number, quality: number): Promise<Blob> {
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * scale)); c.height = Math.max(1, Math.round(img.naturalHeight * scale));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('compression'))), 'image/jpeg', quality))
    .finally(() => { c.width = c.height = 0; }); // sur iPhone, la mémoire des canvas est limitée : on la rend tout de suite
}

/**
 * Réduit une photo : 960 px pour la regarder (environ 100 à 250 Ko), 360 px pour les vignettes.
 * À appeler une photo à la fois : ouverte en entier, une photo d'iPhone prend 50 à 190 Mo de mémoire.
 */
export async function shrink(f: Blob): Promise<{ photo: Blob; mini: Blob }> {
  const url = URL.createObjectURL(f), img = new Image();
  try {
    img.src = url;
    await img.decode();
    return { photo: await draw(img, MAX, 0.65), mini: await draw(img, MINI, 0.6) };
  } finally { img.removeAttribute('src'); URL.revokeObjectURL(url); }
}
