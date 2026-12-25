import type { Activity, Idea, Swipe } from './supabase';
import { byTime, estimateLeg } from './logic';

/* ---------- Où en est la journée ---------- */

type Timed = Pick<Activity, 'id' | 'time' | 'done' | 'tag' | 'title'>;
export type DayView<T> = { current: T | null; next: T | null; free: T[] };

const low = (s: string) => s.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu, '');
const tagOf = (a: { tag: string | null }) => low(a.tag ?? '');

export const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const hhmm = (min: number) => { const m = Math.max(0, Math.min(1439, Math.round(min))); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const minutesNow = (now: Date) => now.getHours() * 60 + now.getMinutes();

/** Trajet, logement : ni remplaçable, ni gâché par la pluie. */
export const isLogistics = (a: { tag: string | null }) => /^(trajet|vol|logement|ryokan|hotel)$/.test(tagOf(a));

/** Durée supposée, faute d'heure de fin dans le programme. */
export const assumedMinutes = (a: { tag: string | null }) => (/^(logement|ryokan|hotel)$/.test(tagOf(a)) ? 60 : tagOf(a) === 'excursion' ? 480 : 180);

/** Ce qui est en cours, ce qui suit, et ce qui n'a pas d'heure, à la minute `min` de la journée. */
export function dayView<T extends Timed>(dayActs: T[], min: number): DayView<T> {
  const todo = byTime(dayActs.filter((a) => !a.done));
  const timed = todo.filter((a) => a.time);
  const next = timed.find((a) => minutesOf(a.time!) > min) ?? null;
  const last = timed.filter((a) => minutesOf(a.time!) <= min).pop() ?? null;
  const current = last && min < minutesOf(last.time!) + assumedMinutes(last) ? last : null;
  return { current, next, free: todo.filter((a) => !a.time) };
}

/* ---------- Plan B ---------- */

export type Setting = 'indoor' | 'outdoor' | 'unknown';
type Sort = { title: string; tag: string | null };

const OUT = /plein air|\b(jardins?|parc|sentier|randonnee|mont|mount|lac|temples?|sanctuaire|balade|promenade|plage|cascade)\b|-(ji|dera)\b/;
const IN = /\b(musees?|museum|aquarium|teamlab|cafe|karaoke|galerie|arcades?|couvert|nishiki|kuromon|ramen|sushi|soba|tempura|izakaya|monja\w*|okonomiyaki|cinema)\b/;
const IN_TAGS = /^(restaurant|bar|cafe|shopping|musees?|ghibli|sumo|onsen|atelier)$/;
const OUT_TAGS = /^(marche|randonnee|balade|nature|temples?|photo|street|street food|excursion|jardin)$/;

/** À l'abri ou dehors, d'après le titre puis l'étiquette. Dans le doute : « unknown ». */
export function settingOf(a: Sort): Setting {
  const t = low(a.title), g = tagOf(a);
  if (OUT.test(t)) return 'outdoor';
  if (IN.test(t) || IN_TAGS.test(g)) return 'indoor';
  return OUT_TAGS.test(g) ? 'outdoor' : 'unknown';
}
const isHike = (a: Sort) => /^(marche|randonnee|excursion)$/.test(tagOf(a)) || /\b(sentier|randonnee|mont|mount|ascension|sommet|hiking)\b/.test(low(a.title));
const isRestful = (a: Sort) => /^(restaurant|cafe|onsen|bar)$/.test(tagOf(a)) || /\b(cafe|onsen|sento)\b/.test(low(a.title));
const eveningOnly = (a: Sort) => tagOf(a) === 'bar' || /\b(le soir|bars?|yokocho|golden gai|izakaya)\b/.test(low(a.title));
const dayOnly = (a: Sort) => /^(temples?|nature|marche|randonnee|excursion|musees?|ghibli|culture|atelier|photo)$/.test(tagOf(a)) || /\b(jardins?|parc|musees?|temple|sanctuaire)\b/.test(low(a.title));

/** Une réservation (faite ou à faire) ne se déplace pas à l'improviste. */
export function needsBooking(a: { notes: string | null; booking?: string | null }): boolean {
  if (a.booking) return a.booking !== 'none';
  return /reserv|billet/.test(low(a.notes ?? '').replace(/\b(sans|pas besoin de|inutile de|pas de) (reserv\w*|billets?)/g, ''));
}

export type Point = { lat: number; lon: number };
export type Reasons = { rain: boolean; tired: boolean };
export type Option = {
  key: string; title: string; note: string | null; minutes: number | null; setting: Setting; score: number;
  source: 'unplaced' | 'planned' | 'liked' | 'idea'; act?: Activity; idea?: Idea;
};
type Input = {
  acts: Activity[]; ideas: Idea[]; swipes: Swipe[]; today: string; min: number; from: Point | null;
  /** Textes qui situent la journée : ville du jour, sinon adresses. */
  places: string[]; reasons: Reasons; replacing?: string | null;
};

/** « Shinjuku, Tokyo » est à Tokyo ; « Okutama (Tokyo) », à deux heures de train, non. */
export function inPlaces(city: string | null | undefined, places: string[]): boolean {
  const words = (s: string) => ` ${low(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  const parts = (city ?? '').replace(/\([^)]*\)/g, '').split(',').map(words).filter((x) => x.trim().length > 2);
  return parts.some((p) => places.some((x) => words(x).includes(p)));
}

/** Range les idées proches qui conviennent à l'heure, à la pluie et à la fatigue. Rien n'est appelé ni payé. */
export function planB({ acts, ideas, swipes, today, min, from, places, reasons, replacing }: Input): Option[] {
  const maxMinutes = reasons.tired ? 35 : 60;
  const evening = min >= 17 * 60;
  const fits = (a: Sort) => !(evening ? dayOnly(a) : eveningOnly(a)) && !(reasons.tired && isHike(a)) && !(reasons.rain && settingOf(a) === 'outdoor');
  const score = (a: Sort, minutes: number | null, base: number) =>
    base + (minutes ?? 25) * (reasons.tired ? 2 : 1) + (reasons.rain && settingOf(a) === 'unknown' ? 30 : 0) - (reasons.tired && isRestful(a) ? 20 : 0);

  const out: Option[] = [];
  for (const a of acts) {
    if (a.done || a.id === replacing || isLogistics(a) || needsBooking(a) || !fits(a)) continue;
    const minutes = from && a.lat != null && a.lon != null ? estimateLeg(from, { lat: a.lat, lon: a.lon }).minutes : null;
    if (minutes != null ? minutes > maxMinutes : a.day !== today && !inPlaces(a.city, places)) continue;
    out.push({ key: 'a' + a.id, title: a.title, note: a.notes, minutes, setting: settingOf(a), source: a.day ? 'planned' : 'unplaced', act: a, score: score(a, minutes, a.day ? 10 : 0) });
  }
  const known = new Set(acts.map((a) => low(a.title)));
  for (const i of ideas) {
    const votes = swipes.filter((s) => s.idea_id === i.id).map((s) => s.vote);
    if (i.matched || votes.includes('no') || known.has(low(i.title)) || !inPlaces(i.city, places) || !fits(i)) continue;
    const liked = votes.includes('yes');
    out.push({ key: 'i' + i.id, title: i.title, note: i.why, minutes: null, setting: settingOf(i), source: liked ? 'liked' : 'idea', idea: i, score: score(i, null, liked ? 5 : 25) });
  }
  return out.sort((a, b) => a.score - b.score || a.title.localeCompare(b.title, 'fr')).slice(0, 6);
}
