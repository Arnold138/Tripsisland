import { isCity, low } from './poster';
import type { DayPlan } from './supabase';

/** Un arrêt de la ligne : une ville et ses jours d'affilée. Revenir dans une ville crée un nouvel arrêt. */
export type Station = { city: string; first: string; last: string; days: number };

export function stations(days: string[], plans: Record<string, Pick<DayPlan, 'city'>>): Station[] {
  const out: Station[] = [];
  for (const day of days) {
    const city = plans[day]?.city?.trim();
    if (!city || !isCity(city)) continue;
    const s = out[out.length - 1];
    if (s && low(s.city) === low(city)) { s.last = day; s.days++; } else out.push({ city, first: day, last: day, days: 1 });
  }
  return out;
}

const gap = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

/** Où est le train aujourd'hui : 0 = premier arrêt, 1,5 = à mi-chemin entre le 2e et le 3e. Il avance un peu chaque jour. */
export function trainAt(list: Station[], today: string): number {
  let i = -1;
  while (i + 1 < list.length && list[i + 1].first <= today) i++;
  if (i < 0) return 0;
  if (i === list.length - 1) return i;
  return i + gap(list[i].first, today) / gap(list[i].first, list[i + 1].first);
}

export const LEFT = 40, RIGHT = 186, ROW = 88, TOP = 34;
const R = 24;
export const stationXY = (i: number) => ({ x: i % 2 ? RIGHT : LEFT, y: TOP + i * ROW });

/** Tracé en plan de métro : tous les tronçons ont la même longueur, la position du train s'y lit donc directement. */
export function linePath(n: number): string {
  let p = `M${LEFT} ${TOP}`;
  for (let i = 0; i < n - 1; i++) {
    const a = stationXY(i), b = stationXY(i + 1), mid = (a.y + b.y) / 2, s = Math.sign(b.x - a.x);
    p += `V${mid - R}Q${a.x} ${mid} ${a.x + s * R} ${mid}H${b.x - s * R}Q${b.x} ${mid} ${b.x} ${mid + R}V${b.y}`;
  }
  return p;
}
