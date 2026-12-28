import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  rows: [] as { path: string }[], files: new Set<string>(), signed: [] as string[][], refuse: (_: string): boolean => false, sending: 0, most: 0, open: 0, mostOpen: 0
}));
vi.mock('../lib/photo', () => ({
  readMeta: async () => ({ lat: 38.7, lon: -9.1, taken_at: null }),
  shrink: async (f: File) => {
    db.mostOpen = Math.max(db.mostOpen, ++db.open); await new Promise((r) => setTimeout(r)); db.open--;
    if (f.name === 'cassée') throw new Error('illisible');
    return { photo: new Blob(['p']), mini: new Blob(['m']) };
  }
}));
vi.mock('../lib/supabase', () => ({
  storedUserId: () => null,
  supabase: {
    from: () => ({
      select: () => ({ eq: async () => ({ data: db.rows, error: null }) }),
      insert: async (r: { path: string }) => { if (db.refuse('ligne')) return { error: new Error('refus') }; db.rows.push(r); return { error: null }; }
    }),
    storage: { from: () => ({
      upload: async (path: string) => {
        db.most = Math.max(db.most, ++db.sending); await new Promise((r) => setTimeout(r, 1)); db.sending--;
        if (db.refuse(path)) return { error: new Error('réseau') };
        if (db.files.has(path)) return { error: new Error('The resource already exists') };
        db.files.add(path); return { error: null };
      },
      createSignedUrls: async (paths: string[]) => { db.signed.push(paths); return { data: paths.map((p) => ({ signedUrl: p.includes('mini/vieille') ? '' : 'lien:' + p + db.signed.length })) }; }
    }) }
  }
}));

import { withLinks } from '../lib/album';
import { ELSEWHERE, groupCities, pick } from '../lib/cities';
import { importing, importPhotos, importSummary } from '../lib/importer';
import type { Activity, Photo } from '../lib/supabase';

const file = (name: string) => new File([name], name);
const many = (n: number) => Array.from({ length: n }, (_, i) => file('photo ' + i));
const HERE = { lat: 38.7, lon: -9.1 };
beforeEach(() => { db.rows = []; db.files.clear(); db.refuse = () => false; db.most = db.mostOpen = 0; });

describe('ajout de photos', () => {
  it('en ajoute 100, une seule ouverte à la fois, avec leur vignette', async () => {
    const steps: number[] = [];
    const p = importPhotos('t', HERE, many(100), (n) => steps.push(n));
    expect(importing()).toBe(true);
    const r = await p;
    expect(importing()).toBe(false);
    expect([r.added, r.gps, r.failed.length, db.rows.length, db.files.size]).toEqual([100, 100, 0, 100, 200]);
    expect(steps.at(-1)).toBe(100);
    expect(db.mostOpen).toBe(1);
    expect(db.most).toBeLessThanOrEqual(6);
  });
  it('ne compte pas une photo qui n’est pas partie, et la renvoie ensuite', async () => {
    let k = 0;
    db.refuse = (p) => p === 'ligne' && ++k <= 2;
    const r = await importPhotos('t', HERE, many(5), () => {});
    expect([r.added, r.failed.length, db.rows.length]).toEqual([3, 2, 3]);
    expect(importSummary(r)).toBe('3 photos ajoutées, 3 avec le lieu · 2 photos ne sont pas parties.');
    const again = await importPhotos('t', HERE, r.failed, () => {});
    expect([again.added, db.rows.length]).toEqual([2, 5]);
  });
  it('n’ajoute pas deux fois la même photo, et passe une photo illisible', async () => {
    await importPhotos('t', HERE, many(3), () => {});
    const r = await importPhotos('t', HERE, [...many(4), file('photo 3'), file('cassée')], () => {});
    expect([r.added, r.already, r.unreadable, db.rows.length]).toEqual([1, 4, 1, 4]);
  });
});

describe('liens des photos', () => {
  it('garde les liens au lieu d’en refaire, et montre la grande photo sans vignette', async () => {
    const l = ['v/neuve.jpg', 'v/vieille.jpg'].map((path) => ({ id: path, path }) as Photo);
    const a = await withLinks(l), n = db.signed.length, b = await withLinks(l);
    expect(b).toEqual(a);
    expect(db.signed.length).toBe(n);
    expect(a[0].mini).toContain('mini/neuve');
    expect(a[1].mini).toBe(a[1].url);
  });
});

describe('villes', () => {
  const TOKYO = { lat: 35.68, lon: 139.76 }, KYOTO = { lat: 35.01, lon: 135.76 }, NARA = { lat: 34.68, lon: 135.83 };
  const japan = { id: 'j', title: 'Japon', lat: 36, lon: 138 };
  const photo = (id: string, day: string | null, at?: { lat: number; lon: number }) => ({ id, taken_at: day, lat: at?.lat ?? null, lon: at?.lon ?? null }) as Photo;
  const act = (o: Partial<Activity>) => ({ id: o.title, title: '', day: null, time: null, done: false, done_at: null, lat: null, lon: null, city: null, ...o }) as Activity;
  const plans = [{ day: 'd1', city: 'Tokyo' }, { day: 'd2', city: 'Kyoto' }];
  const run = (trip: Parameters<typeof groupCities>[0], photos: Photo[], acts: Activity[] = [], p = plans) => groupCities(trip, photos, acts, p, (x) => x.taken_at);
  const names = (g: ReturnType<typeof run>) => g.map((x) => [x.city, x.photos.map((p) => p.id), x.stamps.length]);

  it('sans programme, range tout dans la ville du voyage, même sans GPS', () => {
    const g = run({ id: 'l', title: 'Lisbonne', lat: 38.72, lon: -9.14 }, [photo('a', null, { lat: 38.71, lon: -9.13 }), photo('b', null)], [], []);
    expect(names(g)).toEqual([['Lisbonne', ['a', 'b'], 0]]);
    expect(g[0]).toMatchObject({ lat: 38.71, lon: -9.13 });
  });
  it('suit le lieu de la photo avant le programme du jour', () => {
    const acts = [act({ title: 'temple', day: 'd2', done: true, ...KYOTO }), act({ title: 'cerfs', day: 'd2', city: 'Nara', ...NARA })];
    expect(names(run(japan, [photo('t', 'd1', TOKYO), photo('k', 'd2', KYOTO), photo('n', 'd2', NARA), photo('s', 'd2')], acts)))
      .toEqual([['Tokyo', ['t'], 0], ['Kyoto', ['k', 's'], 1], ['Nara', ['n'], 0]]);
  });
  it('garde une ville qui n’a que des tampons, et sépare les endroits inconnus', () => {
    const g = run(japan, [photo('x', null, TOKYO), photo('y', null, KYOTO), photo('z', null, KYOTO)], [act({ title: 'fait', day: 'd1', done: true, ...TOKYO, city: 'Hakone' })], []);
    expect(names(g).map((x) => x[0])).toEqual(['Hakone', ELSEWHERE]);
    expect(new Set(g.map((x) => x.key)).size).toBe(g.length);
  });
  it('répartit les vignettes sur tout le séjour', () => {
    expect(pick([...Array(11).keys()])).toEqual([0, 2, 4, 6, 8, 10]);
    expect(pick([1, 2])).toEqual([1, 2]);
  });
});
