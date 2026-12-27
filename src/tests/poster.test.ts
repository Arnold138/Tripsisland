import { describe, expect, it } from 'vitest';
import { layout, placeLabels, posterData } from '../lib/poster';

const act = (day: string | null, lat: number | null, lon: number | null, tag: string | null = 'TEMPLE', done = false) => ({ day, lat, lon, tag, done, city: null });
const plans = Object.fromEntries([['2027-02-22', 'Vol'], ['2027-02-23', 'Tokyo'], ['2027-02-24', 'Tokyo'], ['2027-02-25', 'Kyoto'], ['2027-02-26', 'Sapporo'], ['2027-02-27', 'tokyo'], ['2027-02-28', 'Départ']].map(([d, city]) => [d, { city }]));
const days = Object.keys(plans);
const trip = { title: 'Japon', start_date: days[0], end_date: days[6], status: 'upcoming' };
const acts = [act('2027-02-23', 35.55, 139.78, 'TRAJET'), act('2027-02-23', 35.7, 139.8), act('2027-02-25', 35, 135.77), act('2027-02-26', null, null), act('2027-02-24', 35.7, 139.8, 'LOGEMENT'), act(null, 1, 1)];

describe('affiche', () => {
  const p = posterData(trip, days, plans, acts);
  it('suit les villes du programme, sans « Vol » ni « Départ », avec le retour', () => {
    expect(p.stops.map((s) => s.city)).toEqual(['Tokyo', 'Kyoto']);
    expect(p.path).toEqual([0, 1, 0]);
  });
  it('place une ville sur ses lieux, pas sur son aéroport', () => expect(p.stops[0].lat).toBe(35.7));
  it('compte jours, villes et vraies activités', () => expect(p.stats).toEqual([[7, 'jours'], [3, 'villes'], [3, 'activités']]));
  it('écrit les dates', () => expect(p.dates).toBe('22.02 → 28.02.2027'));
  it('supporte un voyage vide', () => {
    const e = posterData({ title: 'X', start_date: null, end_date: null }, [], {}, []);
    expect(e).toEqual({ title: 'X', dates: '', stops: [], path: [], stats: [] });
    expect(layout([], { x: 0, y: 0, w: 10, h: 10 })).toEqual([]);
  });
  const box = { x: 150, y: 700, w: 780, h: 600 };
  const kansai = [[35.68, 139.76], [35.32, 139.53], [35.23, 139.1], [35, 135.77], [34.67, 135.5], [34.69, 135.84], [34.7, 135.2]].map(([lat, lon], i) => ({ city: 'V' + i, lat, lon }));
  it('garde les villes dans le cadre, écartées, nord en haut', () => {
    const l = layout(kansai, box);
    l.forEach((q, i) => {
      expect(q.x).toBeGreaterThanOrEqual(150); expect(q.x).toBeLessThanOrEqual(930); expect(q.y).toBeGreaterThanOrEqual(700); expect(q.y).toBeLessThanOrEqual(1300);
      l.slice(i + 1).forEach((r) => expect(Math.hypot(q.x - r.x, q.y - r.y)).toBeGreaterThan(110));
    });
    expect(l[0].y).toBeLessThan(l[4].y);
  });
  it('centre une ville seule et passe le 180e méridien', () => {
    expect(layout([kansai[0]], box)).toEqual([{ x: 540, y: 1000 }]);
    const [a, b] = layout([{ city: 'Fidji', lat: -17, lon: 178 }, { city: 'Samoa', lat: -14, lon: -172 }], box);
    expect(a.x).toBeLessThan(b.x);
  });
  it('ne superpose pas les noms', () => {
    const l = placeLabels(layout(kansai, box), kansai.map(() => 150), 48, { x: 50, y: 600, w: 980, h: 800 });
    l.forEach((a, i) => l.slice(i + 1).forEach((b) => expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false)));
  });
});
