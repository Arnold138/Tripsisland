/**
 * Commander en japonais, sans réseau ni IA : des phrases fixes, sur les modèles donnés par le guide japonais MATCHA
 * (« plat + nombre + お願いします », « 〜抜きにできますか », « 持ち帰りにできますか », « お会計、お願いします »).
 * Noms des plats : ceux de la carte de chaque maison quand on l'a trouvée (sources dans la pull request).
 */
type Words = { jp: string; yomi: string };
export type Without = Words & { fr: string };
/** Façon de compter : une chose, une part par personne, un sachet. */
type Unit = 'thing' | 'serving' | 'bag';
/** `|` dans `jp` : où couper un nom trop long pour une ligne. */
export type Menu = Words & {
  /** Singulier puis pluriel, après un chiffre : « 2 bols de tendon ». */
  fr: [string, string];
  unit: Unit;
  /** À emporter : `sure` vendu ainsi, `ask` on pose la question. Absent : le choix n'a pas de sens. */
  away?: 'sure' | 'ask';
  /** Ce qu'on peut demander d'enlever. Absent quand le plat n'en contient pas ou qu'il est servi à part. */
  without?: Without[];
  note?: string;
};

const w = (fr: string, jp: string, yomi: string): Without => ({ fr, jp, yomi });

/** Une entrée par adresse de `SPOTS` (`food.ts`). */
export const MENUS: Record<string, Menu> = {
  tsunahachi: { jp: '天ぷら御膳', yomi: 'tenpura gozen', fr: ['menu tempura', 'menus tempura'], unit: 'thing', away: 'ask', without: [w('Crevettes', 'えび', 'ebi')], note: 'Il y a plusieurs menus : montre sur la carte celui que tu veux.' },
  daikokuya: { jp: '海老天丼', yomi: 'ebi tendon', fr: ['bol de tendon aux crevettes', 'bols de tendon aux crevettes'], unit: 'thing', away: 'ask' },
  yabusoba: { jp: 'せいろうそば', yomi: 'seirō soba', fr: ['soba froid', 'soba froids'], unit: 'thing' },
  rengatei: { jp: '元祖|ポークカツレツ', yomi: 'ganso pōku katsuretsu', fr: ['tonkatsu de la maison', 'tonkatsu de la maison'], unit: 'thing', away: 'ask' },
  kondo: { jp: '特製近どう|もんじゃ', yomi: 'tokusei Kondō monja', fr: ['monja de la maison', 'monja de la maison'], unit: 'thing', without: [w('Bœuf', '牛肉', 'gyūniku'), w('Crevettes séchées', '桜えび', 'sakura ebi'), w('Maïs', 'コーン', 'kōn')], note: 'Fruits de mer, bœuf, crevettes séchées, nouilles et maïs. Pour une première fois, l’équipe peut le cuire pour vous.' },
  kurotamago: { jp: '黒たまご', yomi: 'kuro tamago', fr: ['sachet d’œufs noirs', 'sachets d’œufs noirs'], unit: 'bag', note: 'Ils se vendent par sachet, pas à l’unité.' },
  hatsuhana: { jp: '山かけそば', yomi: 'yamakake soba', fr: ['soba à l’igname', 'soba à l’igname'], unit: 'thing', without: [w('Wasabi', 'わさび', 'wasabi'), w('Algue nori', 'のり', 'nori')] },
  matsuba: { jp: 'にしんそば', yomi: 'nishin soba', fr: ['soba au hareng', 'soba au hareng'], unit: 'thing', note: 'L’oignon vert est servi à part.' },
  izuu: { jp: '鯖姿寿司', yomi: 'saba sugata-zushi', fr: ['part de sushi de maquereau', 'parts de sushi de maquereau'], unit: 'serving', away: 'ask' },
  okutan: { jp: 'ゆどうふ一通り', yomi: 'yudōfu hitotōri', fr: ['menu yudofu', 'menus yudofu'], unit: 'serving' },
  mizuno: { jp: '美津の焼', yomi: 'Mizuno-yaki', fr: ['okonomiyaki de la maison', 'okonomiyaki de la maison'], unit: 'thing', away: 'ask', without: [w('Mayonnaise', 'マヨネーズ', 'mayonēzu'), w('Porc', '豚肉', 'butaniku'), w('Calamar', 'いか', 'ika')] },
  aizuya: { jp: '元祖たこ焼き', yomi: 'ganso takoyaki', fr: ['portion de takoyaki', 'portions de takoyaki'], unit: 'thing', away: 'sure', note: 'Ici, la recette d’origine se mange nature : ni sauce, ni mayonnaise, ni oignon vert.' },
  daruma: { jp: '総本店セット', yomi: 'sōhonten setto', fr: ['assortiment de brochettes', 'assortiments de brochettes'], unit: 'thing', away: 'ask', note: 'Neuf brochettes choisies par la maison.' },
  hiraso: { jp: '柿の葉ずし', yomi: 'kakinoha-zushi', fr: ['part de sushi en feuille de kaki', 'parts de sushi en feuille de kaki'], unit: 'serving', away: 'sure' },
  nakatanidou: { jp: 'よもぎ餅', yomi: 'yomogi mochi', fr: ['mochi à l’armoise', 'mochi à l’armoise'], unit: 'thing', away: 'sure', note: 'Vendu à la pièce.' },
  mouriya: { jp: '神戸牛の|ステーキコース', yomi: 'Kōbe-gyū no sutēki kōsu', fr: ['menu steak de bœuf de Kobe', 'menus steak de bœuf de Kobe'], unit: 'serving', without: [w('Ail', 'にんにく', 'ninniku')], note: 'Le prix change selon la pièce : montre sur la carte celle que tu veux.' }
};

const COUNT: Record<Unit, [string, string][]> = {
  thing: [['一つ', 'hitotsu'], ['二つ', 'futatsu'], ['三つ', 'mittsu'], ['四つ', 'yottsu'], ['五つ', 'itsutsu'], ['六つ', 'muttsu']],
  serving: [['一人前', 'ichininmae'], ['二人前', 'nininmae'], ['三人前', 'sanninmae'], ['四人前', 'yoninmae'], ['五人前', 'goninmae'], ['六人前', 'rokuninmae']],
  bag: [['一袋', 'hitofukuro'], ['二袋', 'futafukuro'], ['三袋', 'sanfukuro'], ['四袋', 'yonfukuro'], ['五袋', 'gofukuro'], ['六袋', 'rokufukuro']]
};
export const MOST = COUNT.thing.length;

export type Order = { count: number; away: boolean; without: Without[] };
/** `main` et `more` : morceaux à ne pas couper en fin de ligne. `more` : une ligne par question. */
export type Phrase = { main: string[]; more: string[][]; say: string; fr: string };

/** « de portions », « d’okonomiyaki ». */
export const howMany = (m: Menu) => (/^[aeiouyéœ]/i.test(m.fr[1]) ? `d’${m.fr[1]}` : `de ${m.fr[1]}`);

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function phrase(m: Menu, o: Order): Phrase {
  const n = Math.min(MOST, Math.max(1, Math.round(o.count)));
  const [jpN, yomiN] = COUNT[m.unit][n - 1];
  const away = o.away && !!m.away, sure = away && m.away === 'sure', asks = away && m.away === 'ask', here = !away && m.away === 'sure';
  const more: string[][] = [], say = [`${cap(m.yomi)} o ${yomiN}, ${sure ? 'mochikaeri de ' : ''}onegai shimasu.`], fr = [`${n} ${m.fr[n > 1 ? 1 : 0]}${sure ? ' à emporter' : ''}, s’il vous plaît.`];
  if (here) { more.push(['ここで', '食べます。']); say.push('Koko de tabemasu.'); fr.push('C’est pour manger ici.'); }
  if (asks) { more.push(['持ち帰りに', 'できますか？']); say.push('Mochikaeri ni dekimasu ka ?'); fr.push('C’est possible à emporter ?'); }
  if (o.without.length) {
    more.push([...o.without.map((x, i) => `${x.jp}抜き${i < o.without.length - 1 ? '、' : 'に'}`), 'できますか？']);
    say.push(`${cap(o.without.map((x) => `${x.yomi} nuki`).join(', '))} ni dekimasu ka ?`);
    fr.push(`C’est possible sans ${o.without.map((x) => x.fr.toLocaleLowerCase('fr')).join(' ni ')} ?`);
  }
  return { main: [...`${m.jp}を`.split('|'), `${jpN}、`, ...(sure ? ['持ち帰りで'] : []), 'お願いします。'], more, say: say.join(' '), fr: fr.join(' ') };
}

export const BILL: Phrase = { main: ['お会計、', 'お願いします。'], more: [], say: 'Okaikei, onegai shimasu.', fr: 'L’addition, s’il vous plaît.' };
