import tzLookup from '@photostructure/tz-lookup';

type Place = { lat: number | null; lon: number | null } | null | undefined;

/** Fuseau horaire du premier lieu connu (la photo, sinon le voyage) ; undefined = celui du téléphone. */
export function zoneOf(...places: Place[]): string | undefined {
  for (const p of places) if (p?.lat != null && p.lon != null) { try { return tzLookup(p.lat, p.lon); } catch { /* coordonnées invalides */ } }
  return undefined;
}

/** Date et heure affichées par une horloge dans ce fuseau : { day: 'AAAA-MM-JJ', time: 'HH:MM' }. */
export function localTime(iso: string, zone?: string): { day: string; time: string } {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/**
 * Un appareil photo note l'heure du lieu, sans fuseau : `wall` porte cette heure en heure du téléphone.
 * Renvoie le vrai instant, pour qu'une photo prise à 10 h à Tokyo reste à 10 h même envoyée depuis la France.
 */
export function wallToInstant(wall: Date, zone?: string): Date {
  if (!zone) return wall;
  const target = Date.UTC(wall.getFullYear(), wall.getMonth(), wall.getDate(), wall.getHours(), wall.getMinutes());
  let t = target;
  for (let i = 0; i < 2; i++) {
    const l = localTime(new Date(t).toISOString(), zone);
    t += target - Date.parse(`${l.day}T${l.time}:00Z`);
  }
  return new Date(t + wall.getSeconds() * 1000);
}
