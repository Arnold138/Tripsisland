import type { Activity, DayPlan } from './supabase';
import { isLogistics } from './now';

/** Affiche du voyage : une image 9:16 dessinée sur le téléphone, avec le vrai trajet. */
export const W = 1080, H = 1920;
export type Stop = { city: string; lat: number; lon: number };
export type Pt = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };
export type PosterData = { title: string; dates: string; stops: Stop[]; /** Trajet, en indices de `stops`. */ path: number[]; stats: [number, string][] };

export const low = (s: string) => s.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu, '').trim();
const NOT_CITY = /^(vol|depart|retour|arrivee|trajet|transit|avion|en route|voyage)\b/;
/** « Vol », « Départ »… : une étape du programme, pas une ville. */
export const isCity = (s: string) => !NOT_CITY.test(low(s));
const median = (l: number[]) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
const many = (n: number, s: string) => s + (n > 1 ? 's' : '');

export function posterData(trip: { title: string; start_date: string | null; end_date: string | null; status?: string }, days: string[], plans: Record<string, Pick<DayPlan, 'city'>>, acts: Pick<Activity, 'day' | 'lat' | 'lon' | 'tag' | 'done' | 'city'>[]): PosterData {
  const order: { city: string; key: string }[] = [], pts = new Map<string, { lat: number; lon: number }[]>(), names = new Map<string, string>();
  for (const day of days) {
    const city = plans[day]?.city?.trim();
    if (!city || !isCity(city)) continue;
    const key = low(city);
    names.set(key, names.get(key) ?? city);
    if (order[order.length - 1]?.key !== key) order.push({ city, key });
    const here = acts.filter((a) => a.day === day && a.lat != null && a.lon != null);
    // Un trajet pointe souvent vers la gare d'arrivée ou l'aéroport : il ne compte que s'il n'y a rien d'autre.
    const sure = here.filter((a) => !isLogistics(a) || low(a.tag ?? '') !== 'trajet');
    pts.set(key, [...(pts.get(key) ?? []), ...(sure.length ? sure : here).map((a) => ({ lat: a.lat!, lon: a.lon! }))]);
  }
  const stops: Stop[] = [], at = new Map<string, number>(), path: number[] = [];
  for (const { key } of order) {
    const l = pts.get(key) ?? [];
    if (!l.length) continue; // ville sans lieu placé : on ne sait pas où la mettre
    if (!at.has(key)) { at.set(key, stops.length); stops.push({ city: names.get(key)!, lat: median(l.map((p) => p.lat)), lon: median(l.map((p) => p.lon)) }); }
    if (path[path.length - 1] !== at.get(key)) path.push(at.get(key)!);
  }
  const real = acts.filter((a) => a.day && !isLogistics(a)), done = real.filter((a) => a.done);
  const n = trip.status === 'past' && done.length ? done.length : real.length;
  const stats: [number, string][] = [];
  if (days.length) stats.push([days.length, many(days.length, 'jour')]);
  if (names.size) stats.push([names.size, many(names.size, 'ville')]);
  if (n) stats.push([n, many(n, 'activité')]);
  const f = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}`;
  return { title: trip.title, dates: trip.start_date && trip.end_date ? `${f(trip.start_date)} → ${f(trip.end_date)}.${trip.end_date.slice(0, 4)}` : '', stops, path, stats };
}

/** Place les villes dans le cadre : nord en haut, étirement limité, et assez d'écart pour lire les noms. */
export function layout(stops: Stop[], box: Box, gap = 130): Pt[] {
  if (!stops.length) return [];
  const mid = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const base = stops[0].lon; // un voyage qui passe le 180e méridien reste d'un seul tenant
  const k = Math.max(0.2, Math.cos((stops.reduce((s, p) => s + p.lat, 0) / stops.length) * Math.PI / 180));
  const raw = stops.map((p) => ({ x: ((((p.lon - base + 540) % 360) + 360) % 360 - 180) * k, y: -p.lat }));
  const xs = raw.map((p) => p.x), ys = raw.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const fx = box.w / Math.max(x1 - x0, 1e-6), fy = box.h / Math.max(y1 - y0, 1e-6);
  const s = Math.min(fx, fy), sx = Math.min(fx, s * 1.9), sy = Math.min(fy, s * 1.9);
  const flat = x1 - x0 < 1e-6 && y1 - y0 < 1e-6;
  const out = raw.map((p) => (flat ? { ...mid } : { x: mid.x + (p.x - (x0 + x1) / 2) * sx, y: mid.y + (p.y - (y0 + y1) / 2) * sy }));
  for (let r = 0; r < 200; r++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      let dx = out[j].x - out[i].x, dy = out[j].y - out[i].y;
      const d = Math.hypot(dx, dy);
      if (d >= gap - 0.5) continue;
      if (d < 1e-3) { dx = Math.cos(j); dy = Math.sin(j); } else { dx /= d; dy /= d; }
      const m = (gap - d) / 2;
      out[i].x -= dx * m; out[i].y -= dy * m; out[j].x += dx * m; out[j].y += dy * m;
      moved = true;
    }
    for (const p of out) { p.x = Math.max(box.x, Math.min(box.x + box.w, p.x)); p.y = Math.max(box.y, Math.min(box.y + box.h, p.y)); }
    if (!moved) break;
  }
  return out;
}

const hit = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** Un côté libre pour chaque nom : ni sur un autre nom, ni sur un point, ni hors du cadre, ni sur le trajet si possible. */
export function placeLabels(pts: Pt[], widths: number[], h: number, frame: Box, route: Pt[] = []): Box[] {
  const placed: Box[] = [];
  const dots = pts.map((p) => ({ x: p.x - 24, y: p.y - 24, w: 48, h: 48 }));
  pts.forEach((p, i) => {
    const w = widths[i], g = 34;
    const spots: Box[] = [
      { x: p.x + g, y: p.y - h / 2, w, h }, { x: p.x - g - w, y: p.y - h / 2, w, h },
      { x: p.x - w / 2, y: p.y - g - h, w, h }, { x: p.x - w / 2, y: p.y + g, w, h },
      { x: p.x + 14, y: p.y - g - h * 0.8, w, h }, { x: p.x - 14 - w, y: p.y - g - h * 0.8, w, h },
      { x: p.x + 14, y: p.y + g * 0.8, w, h }, { x: p.x - 14 - w, y: p.y + g * 0.8, w, h }
    ];
    const cost = (b: Box) => (w * h - hit(b, frame)) * 20 + placed.reduce((s, o) => s + hit(b, o) * 10, 0) + dots.reduce((s, o) => s + hit(b, o) * 6, 0)
      + route.filter((q) => q.x > b.x - 6 && q.x < b.x + b.w + 6 && q.y > b.y && q.y < b.y + b.h).length * 260;
    placed.push(spots.reduce((best, b) => (cost(b) < cost(best) - 1 ? b : best)));
  });
  return placed;
}

export const INKS = [
  { name: 'Orange', bg: '#FF4A1C', ink: '#0E0E0E' },
  { name: 'Noir', bg: '#0E0E0E', ink: '#F4F3EF' },
  { name: 'Bleu', bg: '#2F54EB', ink: '#FFFFFF' },
  { name: 'Clair', bg: '#F4F3EF', ink: '#0E0E0E' }
] as const;

const SANS = "'Inter Tight', system-ui, sans-serif", MONO = "'IBM Plex Mono', ui-monospace, monospace";
/** Le canvas ne déclenche pas lui-même le chargement des polices. */
export const posterFonts = () => Promise.all([document.fonts.load(`700 100px 'Inter Tight'`), document.fonts.load(`500 30px 'IBM Plex Mono'`)]).catch(() => []);

type Leg = { a: Pt; c: Pt; b: Pt; back: boolean };
function legsOf(path: number[], pts: Pt[]): Leg[] {
  const seen = new Set<number>(path.slice(0, 1));
  return path.slice(1).map((n, i) => {
    const a = pts[path[i]], b = pts[n], back = seen.has(n);
    seen.add(n);
    const bend = back ? 0.32 : 0.1, dx = b.x - a.x, dy = b.y - a.y;
    return { a, b, back, c: { x: (a.x + b.x) / 2 - dy * bend, y: (a.y + b.y) / 2 + dx * bend } }; // retour : une grande courbe, à part de l'aller
  });
}
const along = ({ a, b, c }: Leg, t: number): Pt => ({ x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * c.y + t * t * b.y });

export function drawPoster(g: CanvasRenderingContext2D, d: PosterData, look: { bg: string; ink: string }): void {
  const M = 80;
  const spaced = (px: number) => { if ('letterSpacing' in g) (g as unknown as { letterSpacing: string }).letterSpacing = `${px}px`; };
  const mono = (s: string, x: number, y: number) => { g.font = `500 32px ${MONO}`; spaced(2); g.fillText(s.toLocaleUpperCase('fr'), x, y); spaced(0); };
  g.fillStyle = look.bg; g.fillRect(0, 0, W, H);
  g.fillStyle = g.strokeStyle = look.ink;
  g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.lineCap = 'round';

  // Haut et bas laissés libres : Instagram y pose ses boutons.
  mono(['À deux', d.dates].filter(Boolean).join(' · '), M, 270);
  let size = 300;
  const title = () => { g.font = `700 ${size}px ${SANS}`; spaced(-size * 0.05); return g.measureText(d.title).width; };
  while (title() > W - 2 * M && size > 70) size -= 6;
  let name = d.title;
  while (g.measureText(name).width > W - 2 * M && name.length > 2) name = name.replace(/…$/, '').slice(0, -1).trimEnd() + '…';
  g.fillText(name, M - size * 0.03, 300 + size * 0.82); spaced(0);

  const top = 300 + size * 1.1 + 40;
  const frame = { x: 50, y: top, w: W - 100, h: 1400 - top };
  const pts = layout(d.stops, { x: 150, y: top + 90, w: W - 300, h: 1400 - top - 180 });
  const legs = legsOf(d.path, pts);
  for (const l of legs) {
    g.lineWidth = l.back ? 4 : 9; g.globalAlpha = l.back ? 0.4 : 1;
    g.setLineDash(l.back ? [] : [0.1, 22]);
    g.beginPath(); g.moveTo(l.a.x, l.a.y); g.quadraticCurveTo(l.c.x, l.c.y, l.b.x, l.b.y); g.stroke();
  }
  g.setLineDash([]); g.globalAlpha = 1;
  const fs = d.stops.length > 9 ? 36 : 48;
  g.font = `700 ${fs}px ${SANS}`; spaced(-1);
  const route = legs.flatMap((l) => Array.from({ length: 24 }, (_, i) => along(l, (i + 1) / 25)));
  const boxes = placeLabels(pts, d.stops.map((s) => g.measureText(s.city).width), fs, frame, route);
  pts.forEach((p, i) => {
    g.beginPath(); g.arc(p.x, p.y, i === d.path[0] ? 24 : 18, 0, 7);
    g.fillStyle = look.bg; g.fill(); g.lineWidth = 9; g.stroke();
    if (i === d.path[0]) { g.beginPath(); g.arc(p.x, p.y, 9, 0, 7); g.fillStyle = look.ink; g.fill(); }
    const b = boxes[i];
    g.lineWidth = 12; g.strokeStyle = look.bg; g.lineJoin = 'round'; g.strokeText(d.stops[i].city, b.x, b.y + fs * 0.83); // liseré : le nom reste lisible sur le trajet
    g.strokeStyle = g.fillStyle = look.ink; g.fillText(d.stops[i].city, b.x, b.y + fs * 0.83);
  });
  spaced(0);

  const col = (W - 2 * M) / Math.max(3, d.stats.length);
  d.stats.forEach(([n, label], i) => {
    g.font = `700 130px ${SANS}`; spaced(-6); g.fillText(String(n), M - 4 + i * col, 1560); spaced(0);
    mono(label, M + i * col, 1612);
  });
  g.font = `700 40px ${SANS}`; spaced(-1); g.fillText('TripIsland', M, 1700); spaced(0);
}
