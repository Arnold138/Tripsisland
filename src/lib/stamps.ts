import type { Activity } from './supabase';

/** Carnet de tampons : chaque activité faite donne toujours le même tampon, sur les deux téléphones. Rien en base. */
export type Motif = 'plane' | 'train' | 'castle' | 'torii' | 'temple' | 'onsen' | 'house' | 'bowl' | 'glass' | 'lantern' | 'mountain' | 'art' | 'fan' | 'bag' | 'compass' | 'star';
export type Shape = 'round' | 'square' | 'hexa' | 'scallop';
export type StampLook = { motif: Motif; shape: Shape; color: string; tilt: number; label: string; date: string };

const low = (s: string) => s.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu, '');

// Du plus précis au plus vague : le premier qui correspond gagne.
const MOTIFS: [Motif, RegExp][] = [
  ['plane', /\b(vol|avion|aeroport|airport|haneda|narita|kansai airport)\b/],
  ['train', /\b(trajet|shinkansen|train|gare|taxi|bus|ferry)\b|→/],
  ['castle', /\b(chateau|castle|palais|fort)\b/],
  ['torii', /\b(inari|sanctuaire|shrine|jingu|jinja|tenmangu|taisha|torii)\b/],
  ['mountain', /\b(hiking|sentier|randonnee|mont|mount|volcan|nature|cascade|lac|parc|jardins?|foret|bambous?|plage)\b/],
  ['onsen', /\b(onsen|ryokan|bains?|spa|sento)\b/],
  ['house', /\b(logement|hotel|airbnb|appart\w*|machiya|auberge)\b/],
  ['fan', /\b(sumo|kabuki|theatre|spectacle|concert)\b/],
  ['art', /\b(ghibli|musees?|museum|teamlab|galerie|expo\w*|atelier)\b/],
  ['bowl', /\b(restaurant|ramen|sushi|soba|udon|tempura|izakaya|monja\w*|okonomiyaki|omakase|marche|street food|food|dejeuner|diner)\b/],
  ['glass', /\b(bar|cafe|cocktails?|sake|biere|vin)\b/],
  ['temple', /\b(temples?|pagode)\b|-?(dera|ji)\b/],
  ['lantern', /\b(street|yokocho|quartier|rue|soir|balade|sortie)\b/],
  ['bag', /\b(shopping|boutiques?|friperies?|magasins?)\b/],
  ['compass', /\b(excursion|journee|visite)\b/]
];
export function motifOf(a: Pick<Activity, 'title' | 'tag'>): Motif {
  const s = low(`${a.title} ${a.tag ?? ''}`);
  return MOTIFS.find(([, r]) => r.test(s))?.[0] ?? 'star';
}

/** Nom court, lisible sur un tampon : « Kiyomizu-dera et Sannenzaka » devient « Kiyomizu-dera ». */
export function stampLabel(title: string): string {
  const arrow = title.split('→');
  let s = (arrow.length > 1 ? arrow[arrow.length - 1] : title)
    .replace(/\(.*?\)/g, ' ').split(/,| - | – | · | : | et | avec | à la journée| le (?:soir|matin)| du (?:soir|matin)/)[0]
    .replace(/^\s*(?:musée|entraînement de|marché de|temple bouddhiste|temple|balade à|château d[e’']|sanctuaire)\s+/i, (m) => (/château/i.test(m) ? m : ''))
    .replace(/\s+/g, ' ').trim();
  if (!s) s = title.trim();
  const words = s.split(' ');
  let out = words[0];
  for (const w of words.slice(1)) { if ((out + ' ' + w).length > 16) break; out += ' ' + w; }
  out = out.replace(/\s+(?:de|du|des|d’|à|a|la|le|les|in|of)$/i, '');
  return out.length > 18 ? out.slice(0, 17) + '…' : out;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; // mélange : deux identifiants proches ne se ressemblent pas
  return h >>> 0;
}

const SHAPES: Shape[] = ['round', 'square', 'hexa', 'scallop'];
const INKS = ['var(--accent)', 'var(--partner-text)', 'var(--ink)', 'var(--ok-text)'];

/** Jour du tampon : celui du programme, sinon celui où l'activité a été cochée. */
export const stampDay = (a: Pick<Activity, 'day' | 'done_at'>) => a.day ?? a.done_at?.slice(0, 10) ?? null;

export function stampOf(a: Pick<Activity, 'id' | 'title' | 'tag' | 'day' | 'done_at'>): StampLook {
  const h = hash(a.id), day = stampDay(a);
  return {
    motif: motifOf(a), shape: SHAPES[h % 4], color: INKS[(h >>> 4) % 4], tilt: ((h >>> 8) % 19) - 9,
    label: stampLabel(a.title), date: day ? `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(2, 4)}` : ''
  };
}

/** Pages du carnet : une par ville, dans l'ordre du voyage. */
export function stampPages<T extends Pick<Activity, 'day' | 'done' | 'done_at' | 'time' | 'city'>>(acts: T[], cityOf: (day: string) => string | null | undefined): { city: string; items: T[] }[] {
  const pages: { city: string; items: T[] }[] = [];
  const done = acts.filter((a) => a.done).sort((a, b) => (stampDay(a) ?? '9').localeCompare(stampDay(b) ?? '9') || (a.time ?? '99').localeCompare(b.time ?? '99'));
  for (const a of done) {
    const city = a.city || (a.day && cityOf(a.day)) || 'En route';
    const page = pages.find((p) => p.city === city);
    if (page) page.items.push(a); else pages.push({ city, items: [a] });
  }
  return pages;
}
