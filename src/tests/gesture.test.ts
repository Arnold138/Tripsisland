import { describe, expect, it } from 'vitest';
import type { Activity } from '../lib/supabase';
import { GESTURES, gestureAt, placeOf } from '../lib/gesture';

const act = (title: string, time: string | null, tag: string | null = null, done = false) => ({ id: title, title, time, tag, done, day: '2027-03-01' }) as Activity;

describe('le lieu d’une étape', () => {
  it.each([
    ['Fushimi Inari, très tôt', 'TEMPLE', 'shrine'], ['Kitano Tenmangū, fête des pruniers', 'TEMPLE', 'shrine'], ['Visite du sanctuaire Meiji Jingū et de la forêt attenante', 'CULTURE', 'shrine'],
    ['Sensō-ji et Asakusa', 'TEMPLE', 'temple'], ['Kiyomizu-dera et Sannenzaka', 'TEMPLE', 'temple'], ['Tenryu-ji', null, 'temple'], ['Temple bouddhiste Otagi Nenbutsuji', null, 'temple'],
    ['Hakone Onsen Ryokan Yaeikan (nuit du 1er au 2)', 'RYOKAN', 'ryokan'], ['Bain en plein air à Takaragawa Onsen', 'ONSEN', 'onsen'],
    ['Shinsekai et tour Tsūtenkaku', 'STREET', 'kushikatsu'], ['Kushikatsu chez Daruma', 'RESTAURANT', 'kushikatsu'],
    ['Tōdai-ji puis Kasuga Taisha', null, 'temple'], ['Kasuga Taisha puis Tōdai-ji', null, 'shrine']
  ])('%s', (title, tag, want) => expect(placeOf({ title, tag })).toBe(want));
  it.each([
    ['Château d’Osaka', 'TEMPLE'], ['Un lieu sans nom clair', 'TEMPLE'], ['Tokyo → Hakone avec les valises', 'TRAJET'], ['Taxi vers Fushimi Inari', 'TRAJET'], ['Appartement près du temple', 'LOGEMENT'],
    ['Dîner à Kinosaki Onsen', 'RESTAURANT'], ['Inari sushi', 'RESTAURANT'], ['Dōtonbori', 'STREET'], ['Musée Ghibli (Mitaka)', 'GHIBLI'], ['Nara à la journée', 'EXCURSION']
  ])('rien pour %s', (title, tag) => expect(placeOf({ title, tag })).toBeNull());
});

describe('le geste du moment', () => {
  const kyoto = [act('Kiyomizu-dera', '10:30', 'TEMPLE'), act('Kitano Tenmangū', '15:00', 'TEMPLE'), act('Pontocho le soir', '19:00', 'STREET')];
  it('suit l’étape en cours, et rien entre deux', () => {
    expect(gestureAt(kyoto, 9 * 60)).toBeNull();
    expect(gestureAt(kyoto, 11 * 60)).toBe('temple');
    expect(gestureAt(kyoto, 14 * 60)).toBeNull();
    expect(gestureAt(kyoto, 15 * 60)).toBe('shrine');
    expect(gestureAt(kyoto, 20 * 60)).toBeNull();
  });
  it('s’efface quand l’étape est cochée', () => expect(gestureAt([act('Tenryu-ji', '11:00', null, true)], 11 * 60 + 5)).toBeNull());
  const hakone = (done: boolean, ...more: Activity[]) => [act('Tokyo → Hakone', '11:00', 'TRAJET'), act('Ryokan Yaeikan', '15:00', 'RYOKAN', done), ...more];
  it('reste toute la soirée au ryokan, même coché et pendant le dîner', () => {
    expect(gestureAt(hakone(false), 14 * 60)).toBeNull();
    expect(gestureAt(hakone(false), 15 * 60)).toBe('ryokan');
    expect(gestureAt(hakone(true), 22 * 60)).toBe('ryokan');
    expect(gestureAt(hakone(true, act('Dîner', '18:30', 'RESTAURANT')), 19 * 60)).toBe('ryokan');
  });
  it('mais pas si on est ressortis ou repartis', () => {
    expect(gestureAt(hakone(true, act('Musée en plein air', '16:00', 'MUSÉE')), 16 * 60 + 30)).toBeNull();
    expect(gestureAt(hakone(true, act('Train', '17:00', 'TRAJET', true)), 21 * 60)).toBeNull();
  });
});

it('quatre écrans au plus, et des textes courts', () => {
  for (const g of Object.values(GESTURES)) {
    expect(g.steps.length).toBeLessThanOrEqual(4);
    for (const s of g.steps) { expect(s.title.length).toBeLessThanOrEqual(26); expect(s.text.length).toBeLessThanOrEqual(85); }
  }
});
