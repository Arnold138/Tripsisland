import type { AlbumPhoto } from './album';
import { ELSEWHERE, groupCities } from './cities';
import { stampOf, type StampLook } from './stamps';
import type { Activity, DayPlan, Trip } from './supabase';

/** Carte postale : une photo du voyage au recto, un mot au verso. Dessinée sur le téléphone, rien en base. */
export const CW = 1200, CH = 840;
export const OW = 1320, OH = 1880; // image envoyée : le recto au-dessus du verso
export const MAX_WORDS = 280, MAX_TO = 40;
export type Choice<P = AlbumPhoto> = { photo: P; city: string; stamp: StampLook };

const NEAR = 1; // km
const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  Math.hypot((a.lat - b.lat) * 111, (((a.lon - b.lon + 540) % 360) - 180) * 111 * Math.cos((a.lat * Math.PI) / 180));

/**
 * Pour chaque photo, sa ville et son tampon : l'activité faite la plus proche, sinon une activité faite ce jour-là dans la ville,
 * sinon un tampon au nom de la ville. Les plus récentes d'abord, les photos sans date à la fin.
 */
export function cardChoices<P extends AlbumPhoto>(trip: Pick<Trip, 'id' | 'title' | 'lat' | 'lon'>, photos: P[], acts: Activity[], plans: Pick<DayPlan, 'day' | 'city'>[], dayOf: (p: P) => string | null): Choice<P>[] {
  const done = acts.filter((a) => a.done);
  return groupCities(trip, photos, acts, plans, dayOf as (p: unknown) => string | null).flatMap((g) => {
    const city = g.city === ELSEWHERE ? trip.title : g.city;
    return (g.photos as P[]).map((photo) => {
      const day = dayOf(photo), { lat, lon } = photo;
      const close = lat == null || lon == null ? [] : done.flatMap((a) => (a.lat == null || a.lon == null ? [] : [{ a, d: km({ lat, lon }, { lat: a.lat, lon: a.lon }) }]))
        .filter((x) => x.d <= NEAR).sort((x, y) => Number(y.a.day === day) - Number(x.a.day === day) || x.d - y.d);
      // Une photo située loin de tout ne prend pas le tampon d'un autre endroit.
      const act = close[0]?.a ?? (lat == null && day ? g.stamps.find((a) => a.day === day) : undefined);
      return { photo, city, stamp: act ? stampOf(act) : stampOf({ id: photo.id, title: city, tag: null, day, done_at: null }) };
    });
  }).sort((a, b) => (b.photo.taken_at ?? '').localeCompare(a.photo.taken_at ?? ''));
}

/** Coupe un texte en lignes : aux espaces, ou dans un mot plus large que la ligne. */
export function wrap(text: string, width: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  for (const par of text.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().split('\n')) {
    let line = '';
    for (const word of par.split(/ +/)) {
      if (line && measure(`${line} ${word}`) <= width) { line += ` ${word}`; continue; }
      if (line) out.push(line);
      line = '';
      for (const c of word) { if (line && measure(line + c) > width) { out.push(line); line = ''; } line += c; }
    }
    out.push(line);
  }
  return out;
}

/** La plus grande écriture qui tient dans le cadre. À la plus petite, la fin est coupée par « … ». */
export function fit(text: string, w: number, h: number, sizes: { max: number; min: number; lead: number }, measure: (s: string, size: number) => number): { size: number; lines: string[] } {
  for (let size = sizes.max; ; size -= 2) {
    const lines = wrap(text, w, (s) => measure(s, size)), room = Math.max(1, Math.floor(h / (size * sizes.lead)));
    if (lines.length <= room) return { size, lines };
    if (size - 2 < sizes.min) return { size, lines: [...lines.slice(0, room - 1), lines[room - 1] + '…'] };
  }
}

/** Partie de la photo à montrer. `at` va de 0 (haut ou gauche) à 1 (bas ou droite), sur le côté qui dépasse. */
export function crop(iw: number, ih: number, w: number, h: number, at: number) {
  const s = Math.min(iw / w, ih / h), sw = w * s, sh = h * s;
  return { sx: (iw - sw) * at, sy: (ih - sh) * at, sw, sh, tall: ih - sh > iw - sw, /** Part de la photo qui dépasse. */ hidden: 1 - (sw * sh) / (iw * ih) };
}
