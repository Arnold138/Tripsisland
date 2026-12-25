import { describe, expect, it } from 'vitest';
import { bookingGroups, bookingState, cleanUrl, fromLocalInput, toLocalInput } from '../lib/booking';

describe('état de réservation', () => {
  it('se déduit des notes', () => {
    expect(bookingState({ notes: 'Réservé sur Airbnb. Prix noté avant réservation : 57 €.' })).toBe('booked');
    expect(bookingState({ notes: 'À réserver : 158 €, annulation gratuite.' })).toBe('todo');
    expect(bookingState({ notes: 'Spectacle à Namba Parks. À réserver sur Klook ou Viator.' })).toBe('todo');
    expect(bookingState({ notes: 'Billets : 10 janvier à 2h (heure de Paris).' })).toBe('todo');
    expect(bookingState({ notes: 'Pas encore réservé sur Airbnb' })).toBe('todo');
    expect(bookingState({ notes: 'Petites ruelles de yakitori à Shinjuku.' })).toBe('none');
    expect(bookingState({ notes: null })).toBe('none');
  });
  it('le choix fait à la main l’emporte', () => {
    expect(bookingState({ booking: 'none', notes: 'À réserver' })).toBe('none');
    expect(bookingState({ booking: 'booked', notes: 'À réserver' })).toBe('booked');
  });
});

describe('liste À réserver', () => {
  const a = (id: string, x: object) => ({ id, day: '2027-02-25', time: null, done: false, notes: null, booking: 'todo' as const, ...x });
  it('sépare ventes ouvertes, à venir et réservé', () => {
    const g = bookingGroups([
      a('tard', { booking_opens_at: '2027-02-10T01:00:00Z' }), a('tot', { booking_opens_at: '2027-01-10T01:00:00Z' }),
      a('ouvert', { booking_opens_at: '2026-12-01T01:00:00Z', day: '2027-03-05' }), a('sansdate', {}),
      a('ok', { booking: 'booked' }), a('fait', { done: true })
    ], new Date('2026-12-25T12:00:00Z'));
    expect(g.open.map((x) => x.id)).toEqual(['sansdate', 'ouvert']);
    expect(g.soon.map((x) => x.id)).toEqual(['tot', 'tard']);
    expect(g.booked.map((x) => x.id)).toEqual(['ok']);
  });
});

describe('champs de la fiche', () => {
  it('la date d’ouverture fait l’aller-retour sans se décaler', () => {
    expect(fromLocalInput(toLocalInput('2027-01-10T01:00:00.000Z'))).toBe('2027-01-10T01:00:00.000Z');
    expect(toLocalInput(null)).toBe(''); expect(fromLocalInput('')).toBeNull();
  });
  it('n’accepte que des liens web', () => {
    expect(cleanUrl('klook.com/fr')).toBe('https://klook.com/fr');
    expect(cleanUrl('javascript:alert(1)')).toBeNull();
    expect(cleanUrl('pas un lien')).toBeNull();
  });
});
