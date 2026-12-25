import { describe, expect, it } from 'vitest';
import type { Activity, Idea, Swipe } from '../lib/supabase';
import { dayView, hhmm, inPlaces, needsBooking, planB, settingOf } from '../lib/now';
import { firstWet, parseForecast, weatherLine } from '../lib/weather';

const act = (p: Partial<Activity>): Activity => ({
  id: p.title ?? 'x', trip_id: 't', day: '2027-02-24', time: null, title: 'x', place_id: null, address: null, lat: 35.7, lon: 139.8, notes: null, tag: null, done: false,
  created_by: null, station: null, query: null, geo_tried: true, done_at: null, created_at: '', updated_at: null, ...p
});
const idea = (p: Partial<Idea>): Idea => ({ id: p.title ?? 'i', trip_id: 't', title: 'i', city: 'Tokyo', why: null, tag: null, price: null, duration: null, query: null, matched: false, day: null, station: null, ...p });

describe('journée en cours', () => {
  const list = [act({ title: 'Temple', time: '09:30' }), act({ title: 'Dîner', time: '19:00' }), act({ title: 'Libre' })];
  const at = (min: number, l = list) => { const v = dayView(l, min); return [v.current?.title, v.next?.title]; };
  it('distingue avant, pendant, entre deux et après', () => {
    expect(at(8 * 60)).toEqual([undefined, 'Temple']);
    expect(at(10 * 60)).toEqual(['Temple', 'Dîner']);
    expect(at(15 * 60)).toEqual([undefined, 'Dîner']);
    expect(at(23 * 60)).toEqual([undefined, undefined]);
  });
  it('ignore ce qui est fait et garde à part ce qui n’a pas d’heure', () => {
    expect(at(10 * 60, list.map((a) => ({ ...a, done: a.title === 'Temple' })))).toEqual([undefined, 'Dîner']);
    expect(dayView(list, 600).free.map((a) => a.title)).toEqual(['Libre']);
  });
  it('ne dépasse jamais minuit', () => expect(hhmm(1440)).toBe('23:59'));
});

describe('à l’abri ou dehors', () => {
  it.each([['Kanda Yabu Soba', 'RESTAURANT', 'indoor'], ['Monjayaki à Tsukishima', 'STREET', 'indoor'], ['Tenryu-ji', null, 'outdoor'], ['Kiyomizu-dera et Sannenzaka', 'TEMPLE', 'outdoor'],
    ['Visite du sanctuaire Meiji Jingū', 'CULTURE', 'outdoor'], ['Marché de Kuromon', 'STREET', 'indoor'], ['Bain en plein air à Takaragawa Onsen', 'ONSEN', 'outdoor'], ['Bar Centifolia', null, 'unknown']])('%s', (title, tag, want) => {
    expect(settingOf({ title: title!, tag })).toBe(want);
  });
});

describe('plan B', () => {
  const base = { swipes: [] as Swipe[], today: '2027-02-24', min: 14 * 60, from: { lat: 35.7, lon: 139.8 }, places: ['Tokyo'], reasons: { rain: true, tired: false } };
  const names = (p: Partial<Parameters<typeof planB>[0]>) => planB({ ...base, acts: [], ideas: [], ...p }).map((o) => o.title);
  it('s’il pleut, garde l’abri et écarte dehors, loin, réservé, trajets et logements', () => {
    expect(names({ acts: [
      act({ title: 'Ramen', tag: 'RESTAURANT', day: null }), act({ title: 'Jardin', tag: 'NATURE', day: null }), act({ title: 'Loin', tag: 'SHOPPING', lat: 34.7, lon: 135.5 }),
      act({ title: 'Musée Ghibli', tag: 'GHIBLI', notes: 'Billets à réserver le 10' }), act({ title: 'Vol', tag: 'TRAJET' }), act({ title: 'Appart', tag: 'LOGEMENT' }), act({ title: 'Fait', tag: 'SHOPPING', done: true })
    ] })).toEqual(['Ramen']);
  });
  it('si on est fatigués, écarte la marche et préfère s’asseoir', () => {
    expect(names({ reasons: { rain: false, tired: true }, acts: [act({ title: 'Sentier', tag: 'MARCHE', day: null }), act({ title: 'Boutiques', tag: 'SHOPPING', day: null }), act({ title: 'Bains', tag: 'ONSEN', day: null })] })).toEqual(['Bains', 'Boutiques']);
  });
  it('les bars le soir, les musées le jour', () => {
    const acts = [act({ title: 'Golden Gai', tag: 'BAR', day: null }), act({ title: 'Musée', tag: 'MUSÉE', day: null })];
    expect(names({ acts })).toEqual(['Musée']);
    expect(names({ acts, min: 20 * 60 })).toEqual(['Golden Gai']);
  });
  it('idées : coups de cœur d’abord, jamais un non, un doublon ou une autre ville', () => {
    const ideas = [idea({ title: 'Jamais swipée', tag: 'SHOPPING' }), idea({ title: 'Aimée', tag: 'SHOPPING' }), idea({ title: 'Refusée', tag: 'SHOPPING' }), idea({ title: 'Kyoto', tag: 'SHOPPING', city: 'Kyoto' }), idea({ title: 'ramen', tag: 'RESTAURANT' })];
    const swipes: Swipe[] = [{ idea_id: 'Aimée', user_id: 'a', vote: 'yes' }, { idea_id: 'Refusée', user_id: 'a', vote: 'yes' }, { idea_id: 'Refusée', user_id: 'b', vote: 'no' }];
    expect(names({ ideas, swipes, acts: [act({ title: 'Ramen', done: true })] })).toEqual(['Aimée', 'Jamais swipée']);
  });
  it('reconnaît la ville du jour', () => {
    expect(inPlaces('Shinjuku, Tokyo', ['Tokyo'])).toBe(true);
    expect(inPlaces('Okutama (Tokyo)', ['Tokyo'])).toBe(false);
    expect(inPlaces(null, ['Tokyo'])).toBe(false);
  });
  it('repère les réservations', () => {
    expect(needsBooking({ notes: 'Réservé sur Airbnb' })).toBe(true);
    expect(needsBooking({ notes: 'Sans réservation' })).toBe(false);
    expect(needsBooking({ notes: 'Billets', booking: 'none' })).toBe(false);
  });
});

describe('météo', () => {
  const t0 = new Date(2027, 1, 24, 13).getTime();
  const raw = { hourly: { time: [0, 1, 2, 3, 4].map((i) => t0 / 1000 + i * 3600), temperature_2m: [12.4, 12, 11, 10, 10], precipitation: [0, 0, 0, 1.2, 0], precipitation_probability: [0, 10, 20, 80, 10], weather_code: [2, 2, 3, 61, 3] } };
  const hours = parseForecast(raw);
  it('place la pluie sur l’heure où elle tombe', () => {
    expect(firstWet(hours, t0, t0 + 9e6)?.at).toBe(t0 + 2 * 3600_000); // 15 h : l'API la date de 16 h
    expect(firstWet(hours, t0, t0 + 3600_000)).toBeNull();
  });
  it('résume les prochaines heures', () => {
    expect(weatherLine(hours, t0 + 60_000)).toBe('12° · Pluie vers 15 h');
    expect(weatherLine(hours, t0 + 2.5 * 3600_000)).toBe('11° · Pluie jusque vers 16 h');
    expect(weatherLine(hours, t0 + 50 * 3600_000)).toBeNull();
  });
  it('supporte une réponse vide', () => expect(parseForecast({})).toEqual([]));
});
