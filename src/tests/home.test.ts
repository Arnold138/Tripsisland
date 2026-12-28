import { describe, expect, it } from 'vitest';
import { countdown, dateRange, homeTrips, totals } from '../lib/home';
import type { Trip } from '../lib/supabase';

const trip = (id: string, status: string, start: string | null, end: string | null) => ({ id, title: id, status, start_date: start, end_date: end }) as unknown as Trip;
const japon = trip('Japon', 'upcoming', '2027-02-22', '2027-03-11');
const lisbonne = trip('Lisbonne', 'past', '2026-06-15', '2026-12-19');
const islande = trip('Islande', 'upcoming', '2027-08-01', '2027-08-10');
const reve = trip('Rêve', 'upcoming', null, null);

describe('accueil', () => {
  it('met en grand le prochain départ, et les voyages sans date après', () => {
    const r = homeTrips([reve, islande, lisbonne, japon], '2026-12-27');
    expect(r.next?.id).toBe('Japon');
    expect(r.later.map((t) => t.id)).toEqual(['Islande', 'Rêve']);
    expect(r.past.map((t) => t.id)).toEqual(['Lisbonne']);
  });
  it('garde le voyage en grand jusqu’au dernier jour, puis le range dans les souvenirs', () => {
    expect(homeTrips([japon, islande], '2027-03-11').next?.id).toBe('Japon');
    const after = homeTrips([lisbonne, japon, islande], '2027-03-12');
    expect(after.next?.id).toBe('Islande');
    expect(after.past.map((t) => t.id)).toEqual(['Japon', 'Lisbonne']);
  });
  it('ne perd aucun voyage', () => {
    const r = homeTrips([reve, islande, lisbonne, japon], '2027-05-01');
    expect([r.next, ...r.later, ...r.past]).toHaveLength(4);
    expect(homeTrips([], '2027-05-01')).toEqual({ next: null, later: [], past: [] });
  });
  it('compte les jours avant le départ', () => {
    expect(countdown('2027-02-22', new Date(2026, 11, 27))).toBe('Dans 57 jours');
    expect(countdown('2027-02-22', new Date(2027, 1, 21))).toBe('Demain');
    expect(countdown('2027-02-22', new Date(2027, 1, 22))).toBe('En cours');
    expect(countdown(null)).toBe('Date à choisir');
  });
  it('n’écrit l’année deux fois que si elle change', () => {
    expect(dateRange('2027-02-22', '2027-03-11')).toBe('22 févr. → 11 mars 2027');
    expect(dateRange('2026-12-30', '2027-01-02')).toBe('30 déc. 2026 → 2 janv. 2027');
    expect(dateRange(null, null)).toBe('');
  });
  it('résume pays, jours et photos comme les anciens compteurs', () => {
    expect(totals([japon, lisbonne], 1)).toBe('2 pays, 206 jours, 1 photo');
  });
});
