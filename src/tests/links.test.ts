import { describe, expect, it } from 'vitest';
import { embedText, imageType, parseSource, readFound } from '../../supabase/functions/from-link/parse';
import { groupByCity, hasLink, sourceName } from '../lib/logic';

describe('liens partagés', () => {
  it('reconnaît un post X et le ramène à une seule forme', () => {
    const u = 'https://x.com/jack/status/20';
    expect(parseSource('https://twitter.com/jack/status/20?s=46&t=abc')).toEqual({ kind: 'x', url: u, text: '' });
    expect(parseSource('Regarde ! https://mobile.x.com/jack/status/20/video/1')).toEqual({ kind: 'x', url: u, text: 'Regarde !' });
    expect(parseSource('https://x.com/jack').kind).toBe('link');
    expect(parseSource('https://x.com.evil.test/jack/status/20').kind).toBe('link');
  });
  it('retire le suivi des liens Instagram et garde les autres paramètres', () => {
    expect(parseSource('https://www.instagram.com/reel/AbC/?igsh=zzz&utm_source=x').url).toBe('https://www.instagram.com/reel/AbC/');
    expect(parseSource('https://youtube.com/watch?v=1&t=5').url).toBe('https://youtube.com/watch?v=1&t=5');
    expect(parseSource('bar à Tokyo')).toEqual({ kind: 'none', url: null, text: 'bar à Tokyo' });
  });
  it('lit le texte d’un post X intégré', () => {
    expect(embedText('<blockquote><p>Bar &amp; ramen<br>&#x6771;&#20140; &lt;3</p>&mdash; jack</blockquote>')).toBe('Bar & ramen\n東京 <3 — jack');
  });
  it('reconnaît les images par leur contenu', () => {
    expect(imageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe('image/png');
    expect(imageType(new TextEncoder().encode('xxxxftypheic0'))).toBe('heic');
    expect(imageType(new TextEncoder().encode('<!DOCTYPE html>'))).toBeNull();
    expect(imageType(new Uint8Array())).toBeNull();
  });
  it('borne la réponse de l’IA', () => {
    const p = { name: ' Bar  Benfiddich ', city: 'Tokyo', tag: 'bar', summary: 'x'.repeat(999), query: '' };
    const r = readFound({ summary: 'ok', places: [p, p, { name: 3 }, null, ...Array.from({ length: 9 }, (_, i) => ({ ...p, name: 'Lieu ' + i }))] });
    expect(r.places).toHaveLength(5);
    expect(r.places[0]).toMatchObject({ name: 'Bar Benfiddich', tag: 'BAR', query: 'Bar Benfiddich Tokyo' });
    expect(r.places[0].summary).toHaveLength(300);
    expect(readFound(null)).toEqual({ summary: '', places: [] });
  });
  it('nomme la source', () => {
    expect(sourceName('https://www.instagram.com/reel/a/')).toBe('Instagram');
    expect(sourceName('https://netflix.com/a')).toBe('netflix.com');
    expect(sourceName(null)).toBeNull();
    expect(hasLink('vu ici https://x.com/a')).toBe(true); expect(hasLink('ramen')).toBe(false);
  });
});

describe('À placer par ville', () => {
  it('suit l’ordre du voyage, devine la ville par l’adresse, met le reste à la fin', () => {
    const g = groupByCity([
      { id: 1, city: 'Osaka' }, { id: 2, address: '1-13-7 Nishishinjuku, Tōkyō 160-0023, Japon' }, { id: 3 }, { id: 4, city: 'tokyo' }, { id: 5, city: 'Nikko' }, { id: 6, address: 'Narashino, Chiba' }
    ], ['Vol', 'Tokyo', 'Tokyo', 'Kyoto', 'Osaka', 'Nara', null]);
    expect(g.map((x) => [x.city, x.items.map((i) => i.id)])).toEqual([['Tokyo', [2, 4]], ['Osaka', [1]], ['Nikko', [5]], ['Autres lieux', [3, 6]]]);
  });
});
