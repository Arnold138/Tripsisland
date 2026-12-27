// Arrivée dans une ville : ce qui reste à prévoir ou à réserver sur place.
import { toBook, type Act, type Plan } from './missing.ts';

const low = (s: string) => s.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu, '').trim();
/** Même règle que l'app (src/lib/poster.ts) : « Vol » ou « Départ » n'est pas une ville. */
const isCity = (s: string | null): s is string => !!s?.trim() && !/^(vol|depart|retour|arrivee|trajet|transit|avion|en route|voyage)\b/.test(low(s));
const add = (day: string, n: number) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

export type Arrival = {
  city: string; days: string[];
  /** Jours suivants sans rien de prévu, à part un trajet ou le logement. */
  free: string[];
  toBook: { title: string; day: string }[];
  /** Sorties prévues pendant ce séjour, pas encore faites. */
  planned: number; ideas: number;
};

/** Le séjour qui commence aujourd'hui, ou null. Une excursion ou une étape d'un jour ne compte pas : trop de notifications sinon. */
export function arrival(plans: Plan[], acts: Act[], ideas: { city: string | null }[], today: string): Arrival | null {
  const at = new Map(plans.map((p) => [p.day, p.city]));
  const here = at.get(today) ?? null;
  if (!isCity(here)) return null;
  const same = (c: string | null | undefined) => !!c && low(c) === low(here);
  const before = plans.filter((p) => p.day < today && isCity(p.city)).sort((a, b) => a.day.localeCompare(b.day)).pop();
  if (same(before?.city)) return null;
  const days = [today];
  while (same(at.get(add(days[days.length - 1], 1)))) days.push(add(days[days.length - 1], 1));
  if (days.length < 2) return null;
  const live = acts.filter((a): a is Act & { day: string } => !!a.day && days.includes(a.day) && !a.done);
  const outing = live.filter((a) => !/^(trajet|logement|ryokan|hotel|airbnb)$/.test(low(a.tag ?? '')));
  return {
    city: here.trim(), days, planned: outing.length,
    free: days.slice(1).filter((d) => !acts.some((a) => a.day === d && !/^(trajet|logement|ryokan|hotel|airbnb)$/.test(low(a.tag ?? '')))),
    toBook: live.filter(toBook).sort((a, b) => a.day.localeCompare(b.day)).map(({ title, day }) => ({ title, day })),
    ideas: ideas.filter((i) => i.city && low(i.city).split(/[^\p{L}\p{N}-]+/u).includes(low(here))).length
  };
}
