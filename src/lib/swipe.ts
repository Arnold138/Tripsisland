/** Geste sur une carte Match : ce que veut dire un glissement, sans rien savoir de l'écran. */
export type Vote = 'yes' | 'no';

/** Part de la largeur à parcourir pour voter, ou vitesse (px/ms) d'un petit lancer. */
const FAR = 0.32, FAST = 0.45, MIN = 28;

/** Vote choisi quand le doigt se lève ; `null` = la carte revient à sa place. */
export function swipeVote(dx: number, speed: number, width: number): Vote | null {
  const way: Vote = dx > 0 ? 'yes' : 'no';
  if (Math.abs(dx) >= width * FAR) return Math.sign(speed) === -Math.sign(dx) && Math.abs(speed) > FAST ? null : way; // ramenée d'un coup sec : annulé
  if (Math.abs(dx) >= MIN && Math.abs(speed) >= FAST && Math.sign(speed) === Math.sign(dx)) return way;
  return null;
}

/** De 0 (au repos) à 1 (assez loin pour voter). */
export const swipeProgress = (dx: number, width: number) => Math.min(1, Math.abs(dx) / Math.max(1, width * FAR));

/** Un doigt qui part plutôt à l'horizontale vote ; sinon la page défile. */
export const swipeAxis = (dx: number, dy: number): 'x' | 'y' | null =>
  Math.max(Math.abs(dx), Math.abs(dy)) < 8 ? null : Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
