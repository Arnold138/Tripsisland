// Ce qui manque à un voyage : logements, réservations, jours vides, ventes qui ouvrent.
export type Act = {
  title: string; day: string | null; tag: string | null; notes: string | null; done: boolean;
  booking?: 'none' | 'todo' | 'booked' | null; booking_opens_at?: string | null;
};
export type Plan = { day: string; city: string | null };
export type Trip = { title: string; start_date: string; end_date: string };
export type Missing = { kind: 'opening' | 'stay' | 'booking' | 'empty'; day: string; text: string };

const low = (s: string) => s.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu, '');
const add = (d: string, n: number) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const span = (a: string, b: string) => { const out: string[] = []; for (let d = a; d <= b && out.length < 120; d = add(d, 1)) out.push(d); return out; };
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', { ...o, timeZone: 'UTC' });
const num = (d: string) => (d.endsWith('-01') ? '1er' : String(Number(d.slice(8))));
export const dateLabel = (d: string) => `${num(d)} ${fmt(d, { month: 'long' })}`;
const range = (a: string, b: string) => (a.slice(0, 7) === b.slice(0, 7) ? `du ${num(a)} au ${dateLabel(b)}` : `du ${dateLabel(a)} au ${dateLabel(b)}`);

/** Même règle que la liste « À réserver » de l'app (src/lib/booking.ts, v0.11). */
export function toBook(a: Pick<Act, 'booking' | 'notes'>): boolean {
  if (a.booking) return a.booking === 'todo';
  const n = low(a.notes ?? '');
  if (/\b(pas|non) (encore )?reservee?s?\b/.test(n)) return true;
  if (/^reservee?s?\b|\breservee?s? (sur|via|chez|aupres)\b/.test(n)) return false;
  return /\breserver\b|^billets? ?:/.test(n);
}

const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
/** Jour d'ouverture des ventes : le champ prévu, sinon une note « Billets : 10 janvier… ». Heure de Paris. */
export function opensOn(a: Act): string | null {
  if (a.booking_opens_at) return new Date(a.booking_opens_at).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const m = low(a.notes ?? '').match(/^billets? ?: ?(\d{1,2})(?:er)? ([a-z]+)/);
  const month = m ? MONTHS.indexOf(m[2]) + 1 : 0;
  if (!m || !month || !a.day) return null;
  const md = `${String(month).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const year = Number(a.day.slice(0, 4));
  return `${`${year}-${md}` <= a.day ? year : year - 1}-${md}`; // la vente précède toujours la visite
}

const isStay = (a: Act) => /^(logement|ryokan|hotel|airbnb)$/.test(low(a.tag ?? ''));
/** Jour de départ, lu dans « nuits du 5 au 9 » ou « Départ le 1er mars ». Sinon : jusqu'au logement suivant. */
function stayEnd(a: Act & { day: string }): string | null {
  const t = low(`${a.title} ${a.notes ?? ''}`);
  const m = t.match(/\bnuits? du \d{1,2}(?:er)?(?: [a-z]+)? au (\d{1,2})/) ?? t.match(/\bdepart le (\d{1,2})/);
  if (!m) return null;
  for (let d = add(a.day, 1), i = 0; i < 31; d = add(d, 1), i++) if (Number(d.slice(8)) === Number(m[1])) return d;
  return null;
}

/** Du plus pressant au moins pressant. `today` : jour en cours pour le voyage ; le passé est ignoré. */
export function findMissing(trip: Trip, acts: Act[], plans: Plan[], today: string): Missing[] {
  const out: Missing[] = [];
  const from = today > trip.start_date ? today : trip.start_date;
  const days = from <= trip.end_date ? span(from, trip.end_date) : [];
  const city = new Map(plans.map((p) => [p.day, p.city?.trim() ?? '']));
  const away = (d: string) => /^(vol|depart|retour)$/.test(low(city.get(d) ?? '')); // en avion ou déjà reparti
  const live = acts.filter((a): a is Act & { day: string } => !a.done && !!a.day && a.day >= today);

  const todo = live.filter(toBook).sort((a, b) => a.day.localeCompare(b.day));
  const waiting = new Set<Act>();
  for (const a of todo) {
    const o = opensOn(a);
    if (o && o > today) waiting.add(a); // rien à faire avant l'ouverture, sauf prévenir la veille
    if (o === today || o === add(today, 1)) out.push({ kind: 'opening', day: a.day, text: `${a.title} : ouverture ${o === today ? 'aujourd’hui' : 'demain'}` });
  }

  // Nuits sans logement, regroupées. La dernière journée n'a pas de nuit.
  const stays = acts.filter((a): a is Act & { day: string } => !!a.day && isStay(a)).sort((a, b) => a.day.localeCompare(b.day));
  const covered = new Set<string>();
  stays.forEach((s, i) => {
    const end = stayEnd(s) ?? stays.find((x, j) => j > i && x.day > s.day)?.day ?? trip.end_date;
    for (const d of span(s.day, add(end, -1))) covered.add(d);
  });
  const nights = days.filter((d) => d < trip.end_date && !covered.has(d) && !away(d));
  for (let i = 0; i < nights.length;) {
    let j = i;
    while (nights[j + 1] === add(nights[j], 1)) j++;
    const places = [...new Set(nights.slice(i, j + 1).map((d) => city.get(d) ?? ''))];
    out.push({ kind: 'stay', day: nights[i], text: `Pas de logement ${range(nights[i], add(nights[j], 1))}${places.length === 1 && places[0] ? ` (${places[0]})` : ''}` });
    i = j + 1;
  }
  for (const a of todo) if (!waiting.has(a)) out.push({ kind: 'booking', day: a.day, text: `À réserver : ${a.title.replace(/\s*\(nuits? du [^)]*\)/i, '')}` });
  for (const d of days) if (!away(d) && !acts.some((a) => a.day === d)) out.push({ kind: 'empty', day: d, text: `Rien de prévu le ${dateLabel(d)}` });
  return out;
}

/** Écart minimum entre deux rappels : une semaine, puis trois jours le dernier mois, puis chaque jour la dernière semaine. */
export function everyDays(start: string, today: string): number {
  const left = Math.round((Date.parse(start) - Date.parse(today)) / 864e5);
  return left > 30 ? 7 : left > 7 ? 3 : 1;
}
