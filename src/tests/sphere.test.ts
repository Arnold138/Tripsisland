import { describe, expect, it } from 'vitest';
import { between, clusters, projector, turn, vec } from '../lib/sphere';

describe('globe de l’accueil', () => {
  it('place le lieu regardé au centre et son opposé au dos', () => {
    const p = projector({ lon: 138, lat: 36, x: 200, y: 300, r: 150 });
    const [x, y, z] = p(vec([138, 36]));
    expect(x).toBeCloseTo(200); expect(y).toBeCloseTo(300); expect(z).toBeCloseTo(1);
    expect(p(vec([-42, -36]))[2]).toBeCloseTo(-1);
  });
  it('met l’est à droite et le nord en haut', () => {
    const p = projector({ lon: 0, lat: 0, x: 0, y: 0, r: 100 });
    expect(p(vec([20, 0]))[0]).toBeGreaterThan(0);
    expect(p(vec([0, 20]))[1]).toBeLessThan(0);
  });
  it('fait partir et arriver l’avion au bon endroit', () => {
    const a: [number, number] = [2.3, 46.6], b: [number, number] = [138.2, 36.2];
    expect(between(a, b, 0)[0]).toBeCloseTo(2.3); expect(between(a, b, 1)[1]).toBeCloseTo(36.2);
    expect(between(a, b, 0.5)[1]).toBeGreaterThan(50); // par le nord
    expect(between(a, a, 0.5)).toEqual(a);
  });
  it('tourne toujours par le plus court côté', () => {
    expect(turn(170, -170)).toBe(20); expect(turn(-170, 170)).toBe(-20); expect(turn(10, 30)).toBe(20);
  });
  it('regroupe les villes trop proches sans en perdre', () => {
    const g = clusters([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 200, y: 0 }], 80);
    expect(g.map((x) => x.length)).toEqual([2, 1]);
  });
});
