import type { Activity, Idea, Swipe } from './supabase';
import { estimateLeg, km, type Leg } from './logic';
import { isLogistics, needsBooking, type Point } from './now';

/** Position du téléphone. `accuracy` en mètres : au-delà de VAGUE, on ne sait que la ville. */
export type Here = Point & { accuracy: number };

export type Dish = 'okonomiyaki' | 'kushikatsu' | 'takoyaki' | 'soba' | 'saba' | 'tofu' | 'beef' | 'kaki' | 'mochi' | 'tonkatsu' | 'monja' | 'tempura' | 'egg';
export type Spot = Point & {
  id: string; art: Dish; dish: string; house: string; area: string; city: string; address: string;
  /** Une phrase pour la carte, puis ce qu'est le plat et ce qu'il faut savoir. */
  why: string; what: string; tip?: string;
  /** Ouverture et fermeture en minutes, un couple par service. Vide : horaires inconnus. */
  hours: [number, number][];
  /** Jour de fermeture, 0 = dimanche. */
  closed?: number;
};

const h = (a: number, b: number): [number, number] => [a * 60, b * 60];

/**
 * Maisons de référence, vérifiées une par une sur le web le 29 décembre 2026 (sources dans la pull request).
 * Coordonnées : service public d'adresses du Japon (GSI). N'ajouter qu'une adresse dont la réputation a une source.
 */
export const SPOTS: Spot[] = [
  { id: 'tsunahachi', art: 'tempura', dish: 'Tempura', house: 'Tsunahachi', area: 'Shinjuku', city: 'Tokyo', address: '3-31-8 Shinjuku, Shinjuku-ku, Tokyo', lat: 35.690819, lon: 139.703369, hours: [h(11, 22)], why: 'Une institution de la tempura, née dans les années 1920.', what: 'Crevettes, poisson et légumes frits à l’huile de sésame, dans une pâte très légère.', tip: 'Le déjeuner en semaine est le moins cher.' },
  { id: 'daikokuya', art: 'tempura', dish: 'Tendon', house: 'Daikokuya', area: 'Asakusa', city: 'Tokyo', address: '1-38-10 Asakusa, Taito-ku, Tokyo', lat: 35.712776, lon: 139.795532, hours: [h(11, 20)], why: 'Le tendon est la spécialité d’Asakusa. Ici, on en sert depuis 1887.', what: 'Un bol de riz couvert de tempura. Le plus demandé porte quatre grosses crevettes.' },
  { id: 'yabusoba', art: 'soba', dish: 'Soba', house: 'Kanda Yabu Soba', area: 'Kanda', city: 'Tokyo', address: '2-10 Kanda-Awajicho, Chiyoda-ku, Tokyo', lat: 35.697235, lon: 139.768494, hours: [h(11.5, 20.5)], closed: 3, why: 'L’une des plus anciennes maisons de soba de Tokyo.', what: 'Des nouilles de sarrasin fines, coupées à la main.', tip: 'Moins de queue entre 14 h et 18 h.' },
  { id: 'rengatei', art: 'tonkatsu', dish: 'Tonkatsu', house: 'Rengatei', area: 'Ginza', city: 'Tokyo', address: '3-5-16 Ginza, Chuo-ku, Tokyo', lat: 35.672733, lon: 139.76593, hours: [h(11.25, 15), h(17.5, 21)], closed: 0, why: 'Le tonkatsu serait né dans cette maison, en 1899.', what: 'Une côte de porc panée et frite, servie avec du chou émincé.', tip: 'Dernière commande à 14 h le midi et à 20 h le soir.' },
  { id: 'kondo', art: 'monja', dish: 'Monjayaki', house: 'Kondo', area: 'Tsukishima', city: 'Tokyo', address: '3-12-10 Tsukishima, Chuo-ku, Tokyo', lat: 35.662613, lon: 139.781158, hours: [], why: 'Le plat est né dans ce quartier, qui compte environ 80 restaurants de monja. Celui-ci remonte à 1950.', what: 'Une pâte très fluide au chou, à racler vous-mêmes sur la plaque chaude.' },
  { id: 'kurotamago', art: 'egg', dish: 'Œufs noirs', house: 'Kurotamago-kan', area: 'Ōwakudani', city: 'Hakone', address: '1251 Sengokuhara, Hakone, Kanagawa', lat: 35.247826, lon: 139.019028, hours: [h(9, 16 + 1 / 3)], why: 'Ils cuisent dans l’eau de la source chaude d’Ōwakudani. On dit qu’un œuf ajoute sept ans de vie.', what: 'Des œufs durs dont la coquille noircit dans l’eau volcanique.', tip: '500 yens les cinq.' },
  { id: 'hatsuhana', art: 'soba', dish: 'Soba à l’igname', house: 'Hatsuhana', area: 'Hakone-Yumoto', city: 'Hakone', address: '635 Yumoto, Hakone, Kanagawa', lat: 35.231049, lon: 139.102493, hours: [h(10, 19)], closed: 3, why: 'La maison de soba de Hakone-Yumoto depuis 1934.', what: 'Des nouilles de sarrasin et d’œuf, faites sans eau et servies avec de l’igname râpée.' },
  { id: 'matsuba', art: 'soba', dish: 'Soba au hareng', house: 'Matsuba', area: 'Gion', city: 'Kyoto', address: '192 Kawabatacho, Higashiyama-ku, Kyoto', lat: 35.003975, lon: 135.771973, hours: [h(11, 21.25)], closed: 3, why: 'C’est la maison qui a créé ce plat, en 1882.', what: 'Un bol de soba chaud, avec un filet de hareng mijoté posé dessus.' },
  { id: 'izuu', art: 'saba', dish: 'Sushi de maquereau', house: 'Izuu', area: 'Gion', city: 'Kyoto', address: '367 Kiyomotocho, Higashiyama-ku, Kyoto', lat: 35.004879, lon: 135.77478, hours: [h(11, 21)], closed: 2, why: 'La spécialité de cette maison ouverte en 1781, citée par le guide Michelin (Bib Gourmand 2026).', what: 'Du maquereau salé et du riz, pressés dans une algue kombu.' },
  { id: 'okutan', art: 'tofu', dish: 'Yudofu', house: 'Okutan', area: 'Nanzen-ji', city: 'Kyoto', address: '86-30 Nanzenji Fukuchicho, Sakyo-ku, Kyoto', lat: 35.010761, lon: 135.789108, hours: [h(11, 15.75)], closed: 4, why: 'Une maison de tofu fondée en 1635, à côté du temple Nanzen-ji.', what: 'Du tofu chaud servi dans son bouillon, avec plusieurs petits plats.', tip: 'Ferme plus tôt quand il n’y a plus de tofu. Prévoir des espèces.' },
  { id: 'mizuno', art: 'okonomiyaki', dish: 'Okonomiyaki', house: 'Mizuno', area: 'Dōtonbori', city: 'Osaka', address: '1-4-15 Dotonbori, Chuo-ku, Osaka', lat: 34.668369, lon: 135.503189, hours: [h(11, 22)], why: 'Cette maison grille ses okonomiyaki à Dōtonbori depuis 1945.', what: 'Une galette épaisse au chou, grillée devant vous.', tip: 'Cité six ans de suite par le guide Michelin (Bib Gourmand). Souvent la queue aux heures de repas.' },
  { id: 'aizuya', art: 'takoyaki', dish: 'Takoyaki', house: 'Aizuya', area: 'Namba', city: 'Osaka', address: 'NAMBA Nannan, 5 Namba, Chuo-ku, Osaka', lat: 34.664921, lon: 135.501114, hours: [h(11, 22)], why: 'La maison se présente comme l’inventrice des takoyaki.', what: 'Des boulettes au poulpe, à manger brûlantes.', tip: 'Au sous-sol, dans la galerie NAMBA Nannan.' },
  { id: 'daruma', art: 'kushikatsu', dish: 'Kushikatsu', house: 'Daruma', area: 'Shinsekai', city: 'Osaka', address: '2-3-9 Ebisuhigashi, Naniwa-ku, Osaka', lat: 34.651558, lon: 135.506226, hours: [h(11, 22.5)], why: 'La maison mère, au pied de la tour Tsūtenkaku depuis 1929.', what: 'Des brochettes panées et frites, à tremper une seule fois dans la sauce.', tip: 'Prévoir des espèces.' },
  { id: 'hiraso', art: 'kaki', dish: 'Sushi en feuille de kaki', house: 'Hiraso', area: 'Naramachi', city: 'Nara', address: '30-1 Imamikadocho, Nara', lat: 34.680099, lon: 135.830322, hours: [h(11.5, 20.5)], closed: 1, why: 'La spécialité de Nara, et celle de cette maison.', what: 'De petits sushis pressés, emballés dans une feuille de kakier.' },
  { id: 'nakatanidou', art: 'mochi', dish: 'Mochi à l’armoise', house: 'Nakatanidou', area: 'centre de Nara', city: 'Nara', address: '29 Hashimotocho, Nara', lat: 34.681683, lon: 135.828613, hours: [h(10, 19)], why: 'Célèbre pour son mochi pilé à toute vitesse, devant les passants.', what: 'Un gâteau de riz tiède à l’armoise, fourré aux haricots rouges.', tip: 'Prévoir des espèces.' },
  { id: 'mouriya', art: 'beef', dish: 'Bœuf de Kobe', house: 'Mouriya', area: 'Sannomiya', city: 'Kobe', address: '2-1-17 Shimoyamate-dori, Chuo-ku, Kobe', lat: 34.693119, lon: 135.191193, hours: [h(11, 22)], why: 'La maison sert du bœuf de Kobe depuis 1885.', what: 'Un bœuf très persillé, grillé devant vous sur la plaque.', tip: 'Dernière commande à 21 h. Table à réserver sur leur site.' }
];

const NEAR = 0.8, CITY = 12, VAGUE = 1500; // km, km, mètres
const LAST = 30, SOON = 120; // minutes : arriver avant la fin du service ; ouverture assez proche pour en parler
const low = (s: string) => s.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu, '');

export type Bite = { spot: Spot; leg: Leg; near: boolean; /** Pas encore ouvert : minute d'ouverture. */ opens: number | null };

export const biteTitle = (s: Spot) => `${s.dish} chez ${s.house}`;

/** L'activité du programme qui parle déjà de cette maison, s'il y en a une. */
export const actOf = <T extends Pick<Activity, 'title' | 'done'>>(s: Spot, acts: T[]): T | undefined => {
  const mine = acts.filter((a) => new RegExp(`(^|[^a-z])${low(s.house)}([^a-z]|$)`).test(low(a.title)));
  return mine.find((a) => a.done) ?? mine[0];
};

/** Le service où l'on arrive à temps, ou celui qui ouvre bientôt. `null` : rien d'utile aujourd'hui. */
function service(s: Spot, now: Date, minutes: number): { opens: number | null } | null {
  if (s.closed === now.getDay()) return null;
  if (!s.hours.length) return { opens: null };
  const min = now.getHours() * 60 + now.getMinutes();
  const next = s.hours.find(([, end]) => min + minutes <= end - LAST);
  if (!next || next[0] - min > SOON) return null;
  return { opens: next[0] > min ? next[0] : null };
}

/**
 * Ce qu'il faut manger ici, le plus proche d'abord : dans le quartier si on y est, sinon dans la ville.
 * Écarte ce qui est goûté, fermé aujourd'hui ou trop tard. Rien n'est appelé ni payé.
 */
export function bites(here: Here, acts: Pick<Activity, 'title' | 'done'>[], now: Date): Bite[] {
  return SPOTS.flatMap((spot) => {
    const d = km(here, spot);
    if (d > CITY || actOf(spot, acts)?.done) return [];
    const leg = estimateLeg(here, spot), open = service(spot, now, leg.minutes);
    return open ? [{ spot, leg, near: d <= NEAR && here.accuracy <= VAGUE, opens: open.opens }] : [];
  }).sort((a, b) => a.leg.km - b.leg.km);
}

export type Wish = { act: Activity; leg: Leg };

/** Vos matchs pas encore faits, à pied d'ici. Seulement si vous avez dit oui tous les deux. */
export function wishes(here: Here, { acts, ideas, swipes, today }: { acts: Activity[]; ideas: Idea[]; swipes: Swipe[]; today: string }): Wish[] {
  if (here.accuracy > VAGUE) return [];
  const both = new Set(ideas.filter((i) => i.matched && new Set(swipes.filter((s) => s.idea_id === i.id && s.vote === 'yes').map((s) => s.user_id)).size > 1).map((i) => low(i.title)));
  return acts.flatMap((act) => {
    // Prévu aujourd'hui : déjà à l'écran. Réservé un autre jour : on n'y va pas à l'improviste.
    if (act.done || act.lat == null || act.lon == null || act.day === today || !both.has(low(act.title)) || isLogistics(act) || needsBooking(act)) return [];
    const leg = estimateLeg(here, { lat: act.lat, lon: act.lon });
    return leg.mode === 'walking' ? [{ act, leg }] : [];
  }).sort((a, b) => a.leg.km - b.leg.km);
}
