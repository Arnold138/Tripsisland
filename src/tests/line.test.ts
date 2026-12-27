import { describe, expect, it } from 'vitest';
import { linePath, stations, trainAt } from '../lib/line';

const days = Array.from({ length: 9 }, (_, i) => `2027-03-0${i + 1}`);
const plan = (l: (string | null)[]) => Object.fromEntries(l.map((city, i) => [days[i], { city }]));
const list = stations(days, plan(['Vol', 'Tokyo', 'Tokyo ', null, 'tokyo', 'Kyoto', 'Tokyo', 'Départ', null]));

describe('ligne du voyage', () => {
  it('regroupe les jours d’affilée, garde un retour comme nouvel arrêt et ignore les vols', () => {
    expect(list.map((s) => [s.city, s.first, s.last, s.days])).toEqual([['Tokyo', '2027-03-02', '2027-03-05', 3], ['Kyoto', '2027-03-06', '2027-03-06', 1], ['Tokyo', '2027-03-07', '2027-03-07', 1]]);
  });
  it('fait avancer le train chaque jour, sans dépasser le terminus', () => {
    expect(trainAt(list, '2026-12-26')).toBe(0);
    expect(trainAt(list, '2027-03-01')).toBe(0);
    expect(trainAt(list, '2027-03-02')).toBe(0);
    expect(trainAt(list, '2027-03-04')).toBe(0.5);
    expect(trainAt(list, '2027-03-06')).toBe(1);
    expect(trainAt(list, '2027-05-01')).toBe(2);
  });
  it('dessine un tronçon par trajet', () => {
    expect(linePath(1)).toBe('M40 34');
    expect(linePath(4).match(/H/g)).toHaveLength(3);
  });
});
