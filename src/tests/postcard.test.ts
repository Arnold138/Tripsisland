import { describe, expect, it, vi } from 'vitest';
vi.mock('../lib/supabase', () => ({ supabase: {}, storedUserId: () => null }));
import { cardChoices, crop, fit, wrap } from '../lib/postcard';
import type { AlbumPhoto } from '../lib/album';
import type { Activity } from '../lib/supabase';

const trip = { id: 't', title: 'Japon', lat: 36.2, lon: 138.2 };
const act = (id: string, title: string, day: string, city: string, lat: number | null, lon: number | null, done = true) => ({ id, title, day, city, lat, lon, done, done_at: null, time: null, tag: null }) as Activity;
const pic = (id: string, at: string | null, lat: number | null = null, lon: number | null = null): AlbumPhoto => ({ id, trip_id: 't', path: `t/${id}.jpg`, lat, lon, taken_at: at, created_by: null });
const acts = [
  act('a', 'Kiyomizu-dera', '2027-03-02', 'Kyoto', 34.9949, 135.785),
  act('b', 'Fushimi Inari', '2027-03-03', 'Kyoto', 34.9671, 135.7727),
  act('c', 'Bambouseraie', '2027-03-04', 'Kyoto', 35.017, 135.671, false)
];
const plans = ['2027-03-02', '2027-03-03', '2027-03-04'].map((day) => ({ day, city: 'Kyoto' }));
const choose = (...p: AlbumPhoto[]) => cardChoices(trip, p, acts, plans, (x) => x.taken_at?.slice(0, 10) ?? null);

describe('carte postale', () => {
  it('prend le tampon de l’activité faite à cet endroit, même un autre jour', () => {
    const [c] = choose(pic('p', '2027-03-04T03:00:00Z', 34.995, 135.784));
    expect([c.city, c.stamp.label, c.stamp.date]).toEqual(['Kyoto', 'Kiyomizu-dera', '02.03.27']);
  });
  it('sans lieu, prend une activité faite ce jour-là', () => expect(choose(pic('p', '2027-03-03T03:00:00Z'))[0].stamp.label).toBe('Fushimi Inari'));
  it('sans activité faite, écrit la ville et le jour de la photo', () => {
    const [c] = choose(pic('p', '2027-03-04T03:00:00Z', 35.017, 135.671)); // la bambouseraie n'est pas cochée
    expect([c.stamp.label, c.stamp.date]).toEqual(['Kyoto', '04.03.27']);
  });
  it('n’écrit jamais « Autre étape » : le nom du voyage à la place', () => {
    const [c] = choose(pic('p', null, 48.85, 2.35));
    expect([c.city, c.stamp.label, c.stamp.date]).toEqual(['Japon', 'Japon', '']);
  });
  it('montre les photos récentes d’abord, sans en perdre', () =>
    expect(choose(pic('x', null), pic('1', '2027-03-02T03:00:00Z'), pic('2', '2027-03-04T03:00:00Z')).map((c) => c.photo.id)).toEqual(['2', '1', 'x']));

  const len = (s: string) => [...s].length;
  it('coupe aux espaces, garde les retours à la ligne et casse un mot trop long', () => {
    expect(wrap('un deux trois', 7, len)).toEqual(['un deux', 'trois']);
    expect(wrap('a\n\n\n\nb', 7, len)).toEqual(['a', '', 'b']);
    expect(wrap('abcdefghij', 4, len)).toEqual(['abcd', 'efgh', 'ij']);
  });
  it('écrit plus petit quand le mot est long, et ne déborde jamais', () => {
    const m = (s: string, size: number) => len(s) * size * 0.4, box = { max: 82, min: 34, lead: 1.14 };
    expect(fit('Coucou', 616, 728, box, m).size).toBe(82);
    for (const t of ['mot '.repeat(70), 'x'.repeat(280), 'a\n'.repeat(140), 'Ă\n\n'.repeat(90)]) {
      const r = fit(t, 616, 728, box, m);
      expect(r.lines.length * r.size * 1.14).toBeLessThanOrEqual(728);
      for (const l of r.lines) expect(m(l.replace(/…$/, ''), r.size)).toBeLessThanOrEqual(616);
    }
  });
  it('cadre une photo en hauteur du haut jusqu’en bas', () => {
    expect(crop(720, 960, 1132, 772, 0)).toMatchObject({ sx: 0, sy: 0, sw: 720, tall: true });
    const c = crop(720, 960, 1132, 772, 1);
    expect(c.sy + c.sh).toBeCloseTo(960);
    expect(crop(1132, 772, 1132, 772, 0.4).hidden).toBeCloseTo(0);
  });
});
