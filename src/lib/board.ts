/** Tableau des départs : quelle lettre montrer à chaque instant, pour chaque volet. */
export const COLS = 11;
export const TICK_MS = 70;
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/** Texte en capitales, complété par des volets vides ; coupé s'il est vraiment trop long. */
export const flaps = (text: string, cols = COLS) => text.toLocaleUpperCase('fr').slice(0, 18).padEnd(cols).split('');

/** Nombre de battements avant que le volet `i` s'arrête : la ligne se fige de gauche à droite. */
export const stopAt = (row: number, i: number) => 5 + row * 2 + i;

/** Lettre visible au battement `tick`. Un volet vide ou arrêté montre sa vraie valeur. */
export function flapAt(target: string, row: number, i: number, tick: number): string {
  if (target === ' ' || tick >= stopAt(row, i)) return target;
  return GLYPHS[(row * 11 + i * 7 + tick * 5) % GLYPHS.length];
}

export const lastTick = (rows: string[][]) => Math.max(0, ...rows.map((r, n) => stopAt(n, r.length - 1)));

/** « lun 22 févr », sans point. */
export const boardDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
