import { describe, expect, it } from 'vitest';
import { swipeAxis, swipeProgress, swipeVote } from '../lib/swipe';

describe('swipe', () => {
  it('vote quand la carte va assez loin', () => {
    expect(swipeVote(120, 0, 350)).toBe('yes');
    expect(swipeVote(-120, 0, 350)).toBe('no');
  });
  it('ne vote pas quand on relâche au milieu', () => expect(swipeVote(60, 0.1, 350)).toBeNull());
  it('accepte un petit lancer rapide, pas un tremblement', () => {
    expect(swipeVote(40, 0.9, 350)).toBe('yes');
    expect(swipeVote(-40, -0.9, 350)).toBe('no');
    expect(swipeVote(12, 2, 350)).toBeNull();
  });
  it('un retour sec annule', () => {
    expect(swipeVote(130, -0.9, 350)).toBeNull();
    expect(swipeVote(40, -0.9, 350)).toBeNull();
  });
  it('laisse la page défiler à la verticale', () => {
    expect(swipeAxis(3, 4)).toBeNull();
    expect(swipeAxis(4, 20)).toBe('y');
    expect(swipeAxis(-20, 4)).toBe('x');
  });
  it('progresse de 0 à 1', () => { expect(swipeProgress(0, 350)).toBe(0); expect(swipeProgress(-900, 350)).toBe(1); });
});
