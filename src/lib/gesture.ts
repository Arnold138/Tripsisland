import type { Activity } from './supabase';
import { byTime } from './logic';
import { dayView, isLogistics, minutesOf } from './now';

/* Le bon geste : textes fixes, lisibles sans réseau. Règles vérifiées en décembre 2026 (sources dans la pull request). */

export type Place = 'shrine' | 'temple' | 'ryokan' | 'onsen' | 'kushikatsu';
export type Art = 'torii' | 'bow2' | 'clap' | 'bow1' | 'gate' | 'coin' | 'join' | 'shoes' | 'yukata' | 'wash' | 'towel' | 'basket' | 'dry' | 'pour' | 'dip' | 'cabbage';
export type Step = { art: Art; title: string; text: string };
/** `where` : en haut des écrans. `title`, `hook` et `art` : la carte de Maintenant. Quatre écrans au plus. */
export type Gesture = { where: string; title: string; hook: string; art: Art; steps: Step[] };

const WASH: Step = { art: 'wash', title: 'Lavez-vous avant', text: 'Assis, à la douche, et bien rincés. Le bain sert à se détendre, pas à se laver.' };
const TOWEL: Step = { art: 'towel', title: 'Serviette hors de l’eau', text: 'Posez-la sur la tête ou au bord. Les cheveux longs s’attachent.' };

export const GESTURES: Record<Place, Gesture> = {
  shrine: {
    where: 'Au sanctuaire', title: 'Prier au sanctuaire', hook: 'Deux saluts, deux claps, un salut.', art: 'clap',
    steps: [
      { art: 'torii', title: 'Saluez au torii', text: 'Puis marchez sur le côté : le milieu du chemin est réservé aux dieux.' },
      { art: 'bow2', title: 'Saluez deux fois', text: 'Déposez d’abord une pièce dans le tronc. Le montant est libre.' },
      { art: 'clap', title: 'Frappez deux fois', text: 'Puis priez en silence. Dans un temple bouddhiste, on ne frappe pas.' },
      { art: 'bow1', title: 'Saluez une fois', text: 'Et une dernière fois au torii, en repartant.' }
    ]
  },
  temple: {
    where: 'Au temple', title: 'Prier au temple', hook: 'On joint les mains, sans frapper.', art: 'join',
    steps: [
      { art: 'gate', title: 'Saluez à la porte', text: 'Puis enjambez le seuil en bois, sans marcher dessus.' },
      { art: 'coin', title: 'Offrez une pièce', text: 'Dans le tronc, devant le bâtiment principal. Le montant est libre.' },
      { art: 'join', title: 'Joignez les mains', text: 'Inclinez-vous en silence, sans frapper. Les claps, c’est au sanctuaire.' }
    ]
  },
  ryokan: {
    where: 'Au ryokan', title: 'Mettre le yukata', hook: 'Le pan gauche passe toujours par-dessus.', art: 'yukata',
    steps: [
      { art: 'shoes', title: 'Chaussures à l’entrée', text: 'On met les chaussons. Sur les tatamis, on les enlève aussi.' },
      { art: 'yukata', title: 'Le pan gauche dessus', text: 'Votre côté gauche recouvre le droit, puis on noue la ceinture.' },
      WASH, TOWEL
    ]
  },
  onsen: {
    where: 'Au bain', title: 'Entrer dans le bain', hook: 'On se lave avant, la serviette reste hors de l’eau.', art: 'towel',
    steps: [
      { art: 'basket', title: 'Tout au vestiaire', text: 'On se baigne sans maillot, et jamais de téléphone ni de photo.' },
      WASH, TOWEL,
      { art: 'dry', title: 'Essuyez-vous un peu', text: 'Avec la petite serviette, avant de revenir au vestiaire.' }
    ]
  },
  kushikatsu: {
    where: 'Aux kushikatsu', title: 'Manger un kushikatsu', hook: 'On ne trempe jamais deux fois.', art: 'dip',
    steps: [
      { art: 'pour', title: 'Versez la sauce', text: 'Souvent, une bouteille est sur la table : servez-vous.' },
      { art: 'dip', title: 'Trempez une seule fois', text: 'Si le bac est partagé : avant de croquer, jamais après.' },
      { art: 'cabbage', title: 'Reprenez avec le chou', text: 'Une feuille sert de cuillère pour reprendre de la sauce.' }
    ]
  }
};

const low = (s: string) => s.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu, '');
const EAT = /^(restaurant|bar|cafe|street food)$/;
const NOT_SACRED = /\b(chateau|castle|palais|musees?|museum|aquarium)\b/; // « Château d'Osaka » est étiqueté TEMPLE
const SHRINE = /\b(sanctuaires?|shrine|\w*jingu|\w*jinja|\w*mangu|\w*taisha|toshogu|torii|fushimi inari)\b/;
const TEMPLE = /\b(temples?|pagode|sensoji|todaiji|kinkakuji|ginkakuji|kiyomizudera)\b|-(ji|dera)\b/;

/** Le lieu d'une étape, d'après son titre et son étiquette. Dans le doute : rien, plutôt qu'un mauvais geste. */
export function placeOf(a: Pick<Activity, 'title' | 'tag'>): Place | null {
  const t = low(a.title), tag = low(a.tag ?? '');
  if (/^(trajet|vol)$/.test(tag)) return null;
  if (tag === 'ryokan' || /\bryokan\b/.test(t)) return 'ryokan';
  if (/\b(kushi-?katsu|shinsekai)\b/.test(t)) return 'kushikatsu';
  if (isLogistics(a) || EAT.test(tag)) return null;
  if (tag === 'onsen' || /\b(onsen|sento)\b/.test(t)) return 'onsen';
  if (NOT_SACRED.test(t)) return null;
  const s = t.search(SHRINE), b = t.search(TEMPLE);
  if (s < 0 && b < 0) return null; // l'étiquette TEMPLE seule ne dit pas s'il faut frapper dans ses mains
  return b < 0 || (s >= 0 && s < b) ? 'shrine' : 'temple'; // les deux : le premier nommé
}

/** Le geste à connaître à la minute `min` : celui de l'étape en cours. Le ryokan reste affiché toute la soirée. */
export function gestureAt(dayActs: Activity[], min: number): Place | null {
  const { current } = dayView(dayActs, min);
  const place = current && placeOf(current);
  if (place) return place;
  if (current && !EAT.test(low(current.tag ?? ''))) return null;
  const begun = byTime(dayActs.filter((a) => a.time && minutesOf(a.time) <= min)); // même coché : on y dort
  const stay = begun.map(placeOf).lastIndexOf('ryokan');
  return stay >= 0 && !begun.slice(stay + 1).some(isLogistics) ? 'ryokan' : null;
}
