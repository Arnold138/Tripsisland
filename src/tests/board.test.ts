import { describe, expect, it } from 'vitest';
import { boardDate, flapAt, flaps, lastTick, stopAt } from '../lib/board';

describe('tableau des départs', () => {
  it('remplit la ligne de volets vides', () => {
    expect(flaps('Japon').join('')).toBe('JAPON      ');
    expect(flaps('Nouvelle-Zélande')).toHaveLength(16);
    expect(flaps('Un titre de voyage beaucoup trop long')).toHaveLength(18);
    expect(flaps('102', 1)).toEqual(['1', '0', '2']);
  });
  it('finit toujours sur le vrai texte', () => {
    const rows = [flaps('58', 1), flaps('Japon'), flaps('lun 22 févr')];
    const end = lastTick(rows);
    rows.forEach((r, n) => expect(r.map((c, i) => flapAt(c, n, i, end)).join('')).toBe(r.join('')));
    expect(flapAt('J', 1, 0, Infinity)).toBe('J');
  });
  it('laisse les volets vides immobiles et arrête la ligne de gauche à droite', () => {
    expect(flapAt(' ', 1, 3, 0)).toBe(' ');
    expect(stopAt(1, 0)).toBeLessThan(stopAt(1, 5));
  });
  it('écrit la date sans point', () => expect(boardDate('2027-02-22')).toBe('lun 22 févr'));
});
