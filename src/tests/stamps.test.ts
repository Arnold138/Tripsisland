import { describe, expect, it } from 'vitest';
import { motifOf, stampLabel, stampOf, stampPages } from '../lib/stamps';

const a = (title: string, tag: string | null = null) => ({ title, tag });

describe('tampons', () => {
  it('choisit un motif selon le lieu', () => {
    expect(motifOf(a('Vol retour depuis Haneda', 'TRAJET'))).toBe('plane');
    expect(motifOf(a('Shinkansen Odawara → Kyoto', 'TRAJET'))).toBe('train');
    expect(motifOf(a('Fushimi Inari, très tôt', 'TEMPLE'))).toBe('torii');
    expect(motifOf(a('Kiyomizu-dera et Sannenzaka', 'TEMPLE'))).toBe('temple');
    expect(motifOf(a('Tenryu-ji'))).toBe('temple');
    expect(motifOf(a('Château d’Osaka', 'TEMPLE'))).toBe('castle');
    expect(motifOf(a('Daibutsu Hiking Course', 'MARCHE'))).toBe('mountain');
    expect(motifOf(a('Marché de Kuromon', 'STREET'))).toBe('bowl');
    expect(motifOf(a('Quelque chose'))).toBe('star');
  });
  it('raccourcit le nom', () => {
    expect(stampLabel('Kiyomizu-dera et Sannenzaka')).toBe('Kiyomizu-dera');
    expect(stampLabel('Tokyo → Hakone avec les valises')).toBe('Hakone');
    expect(stampLabel('Entraînement de sumo du matin à Ryogoku')).toBe('sumo');
    expect(stampLabel('Nara à la journée')).toBe('Nara');
    expect(stampLabel('Musée Ghibli (Mitaka)')).toBe('Ghibli');
    expect(stampLabel('Château d’Osaka')).toBe('Château d’Osaka');
    expect(stampLabel('Temple bouddhiste Otagi Nenbutsuji')).toBe('Otagi Nenbutsuji');
    for (const t of ['X', 'Hakone Onsen Ryokan Yaeikan (nuit du 1er au 2)', 'Llanfairpwllgwyngyllgogerychwyrndrobwll', '(sans nom)']) {
      expect(stampLabel(t).length).toBeGreaterThan(0);
      expect(stampLabel(t).length).toBeLessThanOrEqual(18);
    }
  });
  it('donne toujours le même tampon, avec le jour du programme', () => {
    const x = { id: 'abc', title: 'Nara à la journée', tag: 'EXCURSION', day: '2027-03-07', done_at: '2027-03-08T02:00:00Z' };
    expect(stampOf(x)).toEqual(stampOf({ ...x }));
    expect(stampOf(x).date).toBe('07.03.27');
    expect(stampOf({ ...x, day: null }).date).toBe('08.03.27');
    expect(stampOf({ ...x, day: null, done_at: null }).date).toBe('');
  });
  it('range par ville, dans l’ordre du voyage, seulement ce qui est fait', () => {
    const act = (day: string | null, done: boolean, city: string | null = null) => ({ day, done, done_at: null, time: null, city });
    const city = (d: string) => (d < '2027-03-02' ? 'Tokyo' : 'Kyoto');
    const p = stampPages([act('2027-03-04', true), act('2027-02-24', true), act('2027-02-25', false), act('2027-03-01', true, 'Hakone'), act(null, true)], city);
    expect(p.map((x) => [x.city, x.items.length])).toEqual([['Tokyo', 1], ['Hakone', 1], ['Kyoto', 1], ['En route', 1]]);
  });
});
