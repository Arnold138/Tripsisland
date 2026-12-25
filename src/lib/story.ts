import type { AlbumPhoto } from './album';
import { byTime, km } from './logic';
import type { Activity } from './supabase';

export type Pt = { lat: number; lon: number };
export type Chapter = {
  day: string;
  /** Numéro du jour dans le voyage, null si la photo date de la veille ou du lendemain. */
  n: number | null;
  city: string | null;
  acts: Activity[];
  photos: AlbumPhoto[];
  /** Points du jour dans l'ordre des heures : c'est le trait dessiné sur la carte. */
  path: Pt[];
};
export type Story = { mode: 'souvenirs' | 'prevu'; chapters: Chapter[]; loose: AlbumPhoto[]; km: number; places: number };
export type PhotoGroup = Pt & { photos: AlbumPhoto[] };

const located = <T extends { lat: number | null; lon: number | null }>(x: T): x is T & Pt => x.lat != null && x.lon != null;
const shift = (day: string, n: number) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/**
 * Raconte le voyage jour par jour avec ce qui a vraiment eu lieu : activités faites et photos.
 * Tant qu'il n'y a aucun souvenir, montre le parcours prévu.
 * `when` donne le jour et l'heure sur place d'un instant (fuseau de la photo ou du voyage).
 */
export function buildStory(input: {
  days: string[]; acts: Activity[]; photos: AlbumPhoto[]; cities: Record<string, string | null | undefined>;
  when: (iso: string, at?: AlbumPhoto) => { day: string; time: string };
}): Story {
  const { days, acts, photos, cities, when } = input;
  const done = acts.filter((a) => a.done);
  const mode = done.length || photos.length ? 'souvenirs' : 'prevu';
  // Une photo datée hors du voyage (capture, vieille photo) ne crée pas de jour : elle va avec les « sans date ».
  const from = days.length ? shift(days[0], -1) : '', to = days.length ? shift(days[days.length - 1], 1) : '9999';

  const byDay = new Map<string, { acts: Activity[]; photos: { p: AlbumPhoto; time: string }[] }>();
  const at = (day: string) => { let c = byDay.get(day); if (!c) byDay.set(day, (c = { acts: [], photos: [] })); return c; };
  const loose: AlbumPhoto[] = [];

  for (const a of mode === 'prevu' ? acts : done) {
    // Faite sans avoir été placée dans un jour : on prend le jour où elle a été cochée.
    const day = a.day ?? (a.done && a.done_at ? when(a.done_at).day : null);
    if (day && (a.day || days.includes(day))) at(day).acts.push(a);
  }
  for (const p of photos) {
    const w = p.taken_at ? when(p.taken_at, p) : null;
    if (w && w.day >= from && w.day <= to) at(w.day).photos.push({ p, time: w.time }); else loose.push(p);
  }

  const chapters = [...byDay].sort(([a], [b]) => a.localeCompare(b)).map(([day, c]): Chapter => {
    const dayActs = byTime(c.acts);
    const points = byTime<{ time: string | null; lat: number | null; lon: number | null }>([...dayActs, ...c.photos.map(({ p, time }) => ({ time, lat: p.lat, lon: p.lon }))]).filter(located);
    const path: Pt[] = [];
    for (const { lat, lon } of points) if (!path.length || km(path[path.length - 1], { lat, lon }) > 0.1) path.push({ lat, lon });
    const i = days.indexOf(day);
    return { day, n: i < 0 ? null : i + 1, city: cities[day]?.trim() || dayActs.find((a) => a.city)?.city || null, acts: dayActs, photos: byTime(c.photos).map((x) => x.p), path };
  });

  const all = chapters.flatMap((c) => c.path);
  return {
    mode, chapters, loose,
    km: all.reduce((n, p, i) => (i ? n + km(all[i - 1], p) : 0), 0),
    places: chapters.reduce((n, c) => n + c.acts.length, 0)
  };
}

/** Regroupe les photos prises au même endroit ; le rayon suit l'étendue affichée pour que les vignettes ne se recouvrent pas trop. */
export function groupPhotos(photos: AlbumPhoto[], view: Pt[]): PhotoGroup[] {
  const pts = [...view, ...photos.filter(located)];
  if (!pts.length) return [];
  const lat = pts.map((p) => p.lat), lon = pts.map((p) => p.lon);
  const radius = Math.max(0.15, km({ lat: Math.min(...lat), lon: Math.min(...lon) }, { lat: Math.max(...lat), lon: Math.max(...lon) }) * 0.1);
  const groups: PhotoGroup[] = [];
  for (const p of photos.filter(located)) {
    const g = groups.find((x) => km(x, p) <= radius);
    if (g) g.photos.push(p); else groups.push({ lat: p.lat, lon: p.lon, photos: [p] });
  }
  return groups;
}
