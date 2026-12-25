import { useEffect, useState } from 'react';
import { readSnapshot, useRefresh, writeSnapshot } from './offline';
import type { Point } from './now';

/** Une heure de prévision : `at` = début de l'heure, pluie attendue pendant cette heure. */
export type Hour = { at: number; temp: number; chance: number | null; mm: number; code: number };
export type Forecast = { key: string; hours: Hour[] };
export type Weather = { at: string; hours: Hour[] };

const HOUR = 3600_000;
type Raw = { hourly?: { time?: number[]; temperature_2m?: (number | null)[]; precipitation?: (number | null)[]; precipitation_probability?: (number | null)[]; weather_code?: (number | null)[] } };

/** Open-Meteo donne la pluie de l'heure *précédente* : on la remet sur l'heure où elle tombe. */
export function parseForecast(raw: Raw): Hour[] {
  const h = raw?.hourly;
  if (!h?.time?.length) return [];
  const out: Hour[] = [];
  for (let i = 0; i < h.time.length - 1; i++) {
    const temp = h.temperature_2m?.[i];
    if (temp == null) continue;
    const after = h.weather_code?.[i + 1] ?? 0, now = h.weather_code?.[i] ?? 0;
    out.push({ at: h.time[i] * 1000, temp, chance: h.precipitation_probability?.[i + 1] ?? null, mm: h.precipitation?.[i + 1] ?? 0, code: after >= 51 ? after : now >= 51 ? 3 : now });
  }
  return out;
}

export const isWet = (h: Hour) => h.mm >= 0.1 && (h.chance == null ? h.mm >= 0.3 : h.chance >= 50);
const isSnow = (code: number) => (code >= 71 && code <= 77) || code === 85 || code === 86;
export const wetWord = (h: Hour) => (isSnow(h.code) ? 'Neige' : h.code >= 95 ? 'Orage' : 'Pluie');
const sky = (code: number) => (code <= 1 ? 'Ciel dégagé' : code === 2 ? 'Quelques nuages' : code === 45 || code === 48 ? 'Brouillard' : 'Nuageux');
const clock = (at: number) => `${new Date(at).getHours()} h`;

export const hourAt = (hours: Hour[], t: number) => hours.find((h) => h.at <= t && t < h.at + HOUR) ?? null;
/** Première heure de pluie entre deux instants. */
export const firstWet = (hours: Hour[], from: number, to: number) => hours.find((h) => h.at + HOUR > from && h.at < to && isWet(h)) ?? null;

/** « 12° · Pluie vers 15 h », pour les six prochaines heures. */
export function weatherLine(hours: Hour[], now: number): string | null {
  const h = hourAt(hours, now);
  if (!h) return null;
  const temp = `${Math.round(h.temp)}°`;
  if (isWet(h)) {
    const end = hours.find((x) => x.at > now && !isWet(x));
    return `${temp} · ${wetWord(h)}${end ? ` jusque vers ${clock(end.at)}` : ''}`;
  }
  const wet = firstWet(hours, now, now + 6 * HOUR);
  return `${temp} · ${wet ? `${wetWord(wet)} vers ${clock(wet.at)}` : sky(h.code)}`;
}

/**
 * Prévision des deux prochains jours (Open-Meteo, gratuit, sans clé). Le lieu est arrondi à ~10 km.
 * La dernière prévision reste lisible hors ligne ; `null` tant qu'il n'y a rien de sûr à afficher.
 */
export function useWeather(userId: string, point: Point | null): Weather | null {
  const key = point ? `${point.lat.toFixed(1)},${point.lon.toFixed(1)}` : null;
  const read = () => { const s = readSnapshot<Forecast>(userId, 'meteo'); return s && s.data.key === key ? s : null; };
  const [, redraw] = useState(0);
  const [load] = useState(() => {
    let busy: string | null = null;
    return async (user: string, k: string | null) => {
      const s = readSnapshot<Forecast>(user, 'meteo');
      if (!k || busy === k || (s?.data.key === k && Date.now() - Date.parse(s.at) < HOUR / 2)) return;
      busy = k;
      try {
        const [lat, lon] = k.split(',');
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,precipitation,precipitation_probability,weather_code&timezone=auto&timeformat=unixtime&forecast_days=2`);
        const hours = r.ok ? parseForecast(await r.json()) : [];
        if (hours.length) { writeSnapshot<Forecast>(user, 'meteo', { key: k, hours }); redraw((n) => n + 1); }
      } catch { /* pas de réseau : la dernière prévision reste affichée */ } finally { busy = null; }
    };
  });
  const [refresh, setRefresh] = useState(0);
  const [again] = useState(() => () => setRefresh((n) => n + 1));
  useRefresh(again);
  useEffect(() => {
    load(userId, key);
    const t = setInterval(() => load(userId, key), HOUR / 2);
    return () => clearInterval(t);
  }, [load, userId, key, refresh]);
  const s = read();
  return s ? { at: s.at, hours: s.data.hours } : null;
}
