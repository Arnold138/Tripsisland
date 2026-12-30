import { describe, expect, it } from 'vitest';
import { SPOTS } from '../lib/food';
import { MENUS, MOST, howMany, phrase } from '../lib/order';

const none = { count: 2, away: false, without: [] };
const jp = (p: ReturnType<typeof phrase>) => [p.main, ...p.more].map((l) => l.join('')).join(' ');

describe('commander ici', () => {
  it('chaque adresse a son plat, et rien de plus', () => expect(Object.keys(MENUS).sort()).toEqual(SPOTS.map((s) => s.id).sort()));
  it('à emporter, là où c’est vendu ainsi', () => {
    const p = phrase(MENUS.aizuya, { ...none, away: true });
    expect(jp(p)).toBe('元祖たこ焼きを二つ、持ち帰りでお願いします。');
    expect(p.say).toBe('Ganso takoyaki o futatsu, mochikaeri de onegai shimasu.');
    expect(p.fr).toBe('2 portions de takoyaki à emporter, s’il vous plaît.');
  });
  it('au comptoir, dit qu’on mange ici', () => expect(jp(phrase(MENUS.nakatanidou, none))).toBe('よもぎ餅を二つ、お願いします。 ここで食べます。'));
  it('ailleurs, demande si c’est possible à emporter ; à table, ne dit rien', () => {
    expect(jp(phrase(MENUS.daikokuya, { ...none, away: true }))).toBe('海老天丼を二つ、お願いします。 持ち帰りにできますか？');
    expect(jp(phrase(MENUS.daikokuya, none))).toBe('海老天丼を二つ、お願いします。');
  });
  it('sans un ou plusieurs ingrédients', () => {
    const [mayo, porc] = MENUS.mizuno.without!;
    expect(phrase(MENUS.mizuno, { ...none, without: [mayo] }).more[0].join('')).toBe('マヨネーズ抜きにできますか？');
    const p = phrase(MENUS.mizuno, { ...none, count: 1, without: [mayo, porc] });
    expect(p.more[0].join('')).toBe('マヨネーズ抜き、豚肉抜きにできますか？');
    expect(p.say).toBe('Mizuno-yaki o hitotsu, onegai shimasu. Mayonēzu nuki, butaniku nuki ni dekimasu ka ?');
    expect(p.fr).toBe('1 okonomiyaki de la maison, s’il vous plaît. C’est possible sans mayonnaise ni porc ?');
  });
  it('un nom long se coupe au bon endroit et reste entier', () => {
    expect(phrase(MENUS.mouriya, none).main.slice(0, 2)).toEqual(['神戸牛の', 'ステーキコースを']);
    for (const m of Object.values(MENUS)) for (const o of [none, { ...none, away: true, without: m.without ?? [] }]) {
      const p = phrase(m, o);
      expect(jp(p)).not.toContain('|');
      for (const b of p.main) expect(b.length, b).toBeLessThanOrEqual(8); // 342 px de large, 38 px par caractère
    }
  });
  it('« de » ou « d’ »', () => expect([howMany(MENUS.mizuno), howMany(MENUS.aizuya)]).toEqual(['d’okonomiyaki de la maison', 'de portions de takoyaki']));
  it('compte les parts et les sachets avec le bon mot', () => {
    expect(jp(phrase(MENUS.izuu, none))).toBe('鯖姿寿司を二人前、お願いします。');
    expect(jp(phrase(MENUS.kurotamago, { ...none, count: 1 }))).toBe('黒たまごを一袋、お願いします。');
  });
  it('ignore « à emporter » quand le choix n’existe pas, et borne le nombre', () => {
    expect(jp(phrase(MENUS.kondo, { ...none, away: true }))).not.toContain('持ち帰り');
    expect(phrase(MENUS.aizuya, { ...none, count: 99 }).fr).toContain(`${MOST} portions`);
  });
});
