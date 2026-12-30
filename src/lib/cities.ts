import { withLinks, type AlbumPhoto } from './album';
import { readTrip } from './tripdata';
import { stampPages } from './stamps';
import { storedUserId, supabase, type Activity, type DayPlan, type Photo, type Trip } from './supabase';

type Pt = { lat: number; lon: number };
export type CityGroup = { key: string; city: string; lat: number | null; lon: number | null; photos: Photo[]; stamps: Activity[] };
/** Une ville sur le globe : 6 vignettes au plus. */
export type CitySpot = { key: string; tripId: string; city: string; lat: number; lon: number; photos: number; stamps: number; thumbs: { id: string; url: string }[] };

const NEAR = 25, FAR = 60; // km
export const ELSEWHERE = 'Autre étape';
const low = (s: string) => s.trim().toLocaleLowerCase('fr');
const located = <T extends { lat: number | null; lon: number | null }>(p: T): p is T & Pt => p.lat != null && p.lon != null;
const km = (a: Pt, b: Pt) => {
  const r = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};
const middle = (l: Pt[]): Pt | null => (l.length ? { lat: l.reduce((n, p) => n + p.lat, 0) / l.length, lon: l.reduce((n, p) => n + p.lon, 0) / l.length } : null);

/**
 * Range les photos et les tampons d'un voyage par ville. Aucune photo n'est perdue :
 * activité la plus proche, sinon ville du programme ce jour-là, sinon le voyage lui-même.
 * `dayOf` donne le jour sur place d'une photo.
 */
export function groupCities(trip: Pick<Trip, 'id' | 'title' | 'lat' | 'lon'>, photos: Photo[], acts: Activity[], plans: Pick<DayPlan, 'day' | 'city'>[], dayOf: (p: Photo) => string | null): CityGroup[] {
  const plan = new Map(plans.map((p) => [p.day, p.city?.trim() || null]));
  const cityOf = (a: Activity) => a.city?.trim() || (a.day && plan.get(a.day)) || null;
  const marks = acts.filter(located).flatMap((a) => { const city = cityOf(a); return city ? [{ city, lat: a.lat, lon: a.lon }] : []; });
  const center = (city: string) => middle(marks.filter((m) => low(m.city) === low(city)));
  const home = located(trip) ? { lat: trip.lat, lon: trip.lon } : null;

  const groups: CityGroup[] = [];
  const at = (city: string, spot?: Pt) => {
    // « Autre étape » : une par endroit, pour ne pas mélanger deux villes inconnues.
    const key = `${trip.id}:${low(city)}${spot ? `:${spot.lat.toFixed(1)},${spot.lon.toFixed(1)}` : ''}`;
    let g = groups.find((x) => x.key === key || (spot && x.city === city && located(x) && km(x, spot) <= NEAR));
    if (!g) groups.push((g = { key, city, lat: spot?.lat ?? null, lon: spot?.lon ?? null, photos: [], stamps: [] }));
    return g;
  };
  for (const p of photos) {
    const day = dayOf(p), planned = (day && plan.get(day)) || null;
    if (!located(p)) { at(planned ?? trip.title).photos.push(p); continue; }
    const near = marks.map((m) => ({ m, d: km(m, p) })).sort((a, b) => a.d - b.d)[0];
    if (near && near.d <= NEAR) { at(near.m.city).photos.push(p); continue; }
    const c = planned && center(planned);
    if (planned && (!c || km(c, p) <= FAR)) at(planned).photos.push(p);
    else if (!home || km(home, p) <= FAR) at(trip.title).photos.push(p);
    else at(ELSEWHERE, p).photos.push(p);
  }
  for (const page of stampPages(acts, (d) => plan.get(d))) at(page.city === 'En route' ? trip.title : page.city).stamps.push(...page.items);
  for (const g of groups) {
    const c = middle(g.photos.filter(located)) ?? center(g.city) ?? home;
    g.lat = c?.lat ?? null; g.lon = c?.lon ?? null;
  }
  return groups;
}

export async function dayReader(trip: Trip) {
  const { localTime, zoneOf } = await import('./zone');
  return (p: Photo) => (p.taken_at ? localTime(p.taken_at, zoneOf(p, trip)).day : null);
}

/** Six photos réparties sur tout le séjour, plutôt que les six premières. */
export const pick = <T,>(l: T[], n = 6): T[] => (l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.round((i * (l.length - 1)) / (n - 1))]));

async function read(tripIds: string[]) {
  const [t, p, a, d] = await Promise.all([
    supabase.from('trips').select('*').in('id', tripIds),
    supabase.from('photos').select('*').in('trip_id', tripIds).order('taken_at', { ascending: true, nullsFirst: false }),
    supabase.from('activities').select('*').in('trip_id', tripIds),
    supabase.from('day_plans').select('trip_id,day,city').in('trip_id', tripIds)
  ]);
  const error = t.error ?? p.error ?? a.error ?? d.error;
  if (error) throw error;
  return { trips: (t.data ?? []) as Trip[], photos: (p.data ?? []) as Photo[], acts: (a.data ?? []) as Activity[], plans: (d.data ?? []) as DayPlan[] };
}

/** Villes à montrer sur le globe : celles qui ont au moins une photo ou un tampon. Échoue sans réseau. */
export async function fetchCitySpots(tripIds: string[]): Promise<CitySpot[]> {
  if (!tripIds.length) return [];
  const { trips, photos, acts, plans } = await read(tripIds);
  const all = (await Promise.all(trips.map(async (trip) => {
    const mine = <T extends { trip_id: string }>(l: T[]) => l.filter((x) => x.trip_id === trip.id);
    return groupCities(trip, mine(photos), mine(acts), mine(plans), await dayReader(trip)).map((g) => ({ ...g, tripId: trip.id }));
  }))).flat().filter(located);
  const shown = await withLinks(all.flatMap((g) => pick(g.photos)), false);
  const url = new Map(shown.map((p) => [p.id, p.mini]));
  return all.map((g) => ({
    key: g.key, tripId: g.tripId, city: g.city, lat: g.lat, lon: g.lon, photos: g.photos.length, stamps: g.stamps.length,
    thumbs: pick(g.photos).flatMap((p) => { const u = url.get(p.id); return u ? [{ id: p.id, url: u }] : []; })
  }));
}

export type CityAlbum = { trip: Trip; photos: AlbumPhoto[]; stamps: Activity[]; /** Lu sur le téléphone : les photos demandent du réseau. */ offline?: boolean };

/** Toutes les photos et tous les tampons d'une ville. Sans réseau : les tampons gardés sur le téléphone. */
export async function fetchCity(spot: Pick<CitySpot, 'key' | 'tripId'>): Promise<CityAlbum | null> {
  try {
    const { trips: [trip], photos, acts, plans } = await read([spot.tripId]);
    if (!trip) return null;
    const g = groupCities(trip, photos, acts, plans, await dayReader(trip)).find((x) => x.key === spot.key);
    return { trip, photos: await withLinks(g?.photos ?? []), stamps: g?.stamps ?? [] };
  } catch {
    const user = storedUserId(), kept = user ? readTrip(user, spot.tripId)?.data : null;
    if (!kept) return null;
    return { trip: kept.trip, photos: [], stamps: groupCities(kept.trip, [], kept.acts, kept.plans, () => null).find((x) => x.key === spot.key)?.stamps ?? [], offline: true };
  }
}
