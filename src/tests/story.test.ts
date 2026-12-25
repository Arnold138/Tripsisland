import { describe, expect, it } from 'vitest';
import type { AlbumPhoto } from '../lib/album';
import type { Activity } from '../lib/supabase';
import { buildStory, groupPhotos } from '../lib/story';
import { localTime, wallToInstant, zoneOf } from '../lib/zone';

const TOKYO = { lat: 35.68, lon: 139.76 }, KYOTO = { lat: 34.99, lon: 135.76 };
const days = ['2027-02-23', '2027-02-24', '2027-02-25'];
const act = (o: Partial<Activity>) => ({ id: o.title, day: null, time: null, done: false, done_at: null, lat: null, lon: null, city: null, ...o }) as Activity;
const photo = (id: string, taken_at: string | null, at?: { lat: number; lon: number }) => ({ id, taken_at, lat: at?.lat ?? null, lon: at?.lon ?? null }) as AlbumPhoto;
const when = (iso: string, p?: AlbumPhoto) => localTime(iso, zoneOf(p, TOKYO));
const build = (acts: Activity[], photos: AlbumPhoto[] = []) => buildStory({ days, acts, photos, when, cities: { '2027-02-24': 'Tokyo' } });

describe('heure sur place', () => {
  it('garde l’heure de l’appareil photo, quel que soit le fuseau du téléphone', () => {
    const wall = new Date(2027, 1, 24, 7, 30, 12);
    const iso = wallToInstant(wall, zoneOf(TOKYO)).toISOString();
    expect(iso).toBe('2027-02-23T22:30:12.000Z');
    expect(localTime(iso, zoneOf(TOKYO))).toEqual({ day: '2027-02-24', time: '07:30' });
  });
  it('suit l’heure d’été', () => {
    expect(wallToInstant(new Date(2026, 6, 14, 22, 0), 'Europe/Lisbon').toISOString()).toBe('2026-07-14T21:00:00.000Z');
  });
  it('prend le lieu de la photo avant celui du voyage', () => {
    expect(zoneOf({ lat: null, lon: null }, TOKYO)).toBe('Asia/Tokyo');
    expect(zoneOf({ lat: 45.76, lon: 4.84 }, TOKYO)).toBe('Europe/Paris');
    expect(zoneOf(null)).toBeUndefined();
  });
});

describe('récit du voyage', () => {
  it('montre le parcours prévu tant qu’il n’y a aucun souvenir', () => {
    const s = build([act({ title: 'b', day: days[1], time: '10:00', ...TOKYO }), act({ title: 'à placer' })]);
    expect(s.mode).toBe('prevu');
    expect(s.chapters.map((c) => [c.day, c.n, c.city])).toEqual([['2027-02-24', 2, 'Tokyo']]);
  });
  it('ne raconte que ce qui a été fait, et saute les jours vides', () => {
    const s = build([
      act({ title: 'fait', day: days[2], done: true, ...KYOTO }), act({ title: 'pas fait', day: days[0], ...TOKYO }),
      act({ title: 'fait sans jour', done: true, done_at: '2027-02-23T23:00:00Z', ...TOKYO })
    ]);
    expect(s.mode).toBe('souvenirs');
    expect(s.chapters.map((c) => [c.day, c.acts[0].title])).toEqual([['2027-02-24', 'fait sans jour'], ['2027-02-25', 'fait']]);
    expect(s.km).toBeGreaterThan(350); expect(s.km).toBeLessThan(380);
  });
  it('mêle photos et activités dans l’ordre des heures', () => {
    const s = build([act({ title: 'soir', day: days[1], time: '19:00', done: true, ...KYOTO })], [photo('matin', '2027-02-23T22:30:00Z', TOKYO)]);
    expect(s.chapters).toHaveLength(1);
    expect(s.chapters[0].path).toEqual([TOKYO, KYOTO]);
  });
  it('met de côté les photos sans date ou hors du voyage', () => {
    const s = build([], [photo('sans date', null, TOKYO), photo('vieille', '2019-05-01T10:00:00Z'), photo('veille', '2027-02-22T03:00:00Z')]);
    expect(s.loose.map((p) => p.id)).toEqual(['sans date', 'vieille']);
    expect(s.chapters.map((c) => [c.day, c.n])).toEqual([['2027-02-22', null]]);
  });
  it('regroupe les photos d’un même endroit', () => {
    const g = groupPhotos([photo('1', null, TOKYO), photo('2', null, { lat: 35.6805, lon: 139.7605 }), photo('3', null, KYOTO), photo('4', null)], []);
    expect(g.map((x) => x.photos.map((p) => p.id))).toEqual([['1', '2'], ['3']]);
  });
});
