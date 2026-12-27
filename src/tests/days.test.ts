import { describe, expect, it } from 'vitest';
import { openStep, rowSignal } from '../lib/days';

const s = (id: string, time: string | null, done = false) => ({ id, time, done, tag: null, title: id });
const list = [s('b', '18:00'), s('a', '10:00'), s('c', null)];

describe('openStep', () => {
  it('jour passé : rien à ouvrir', () => expect(openStep(list, '2027-02-23', '2027-02-24', 600)).toBeNull());
  it('jour à venir : la première étape pas encore faite', () => {
    expect(openStep(list, '2027-02-25', '2027-02-24', 600)?.a.id).toBe('a');
    expect(openStep([s('a', '10:00', true), s('b', '18:00')], '2027-02-25', '2027-02-24', 600)).toMatchObject({ a: { id: 'b' }, label: 'Ensuite' });
  });
  it('aujourd’hui : suit l’heure, pas les cases cochées', () => {
    const at = (h: number) => openStep(list, 'x', 'x', h * 60);
    expect(at(8)).toMatchObject({ a: { id: 'a' }, label: 'Prochaine étape' });
    expect(at(11)).toMatchObject({ a: { id: 'a' }, label: 'En ce moment' });
    expect(at(15)).toMatchObject({ a: { id: 'b' }, label: 'Prochaine étape' });
    expect(at(22)).toMatchObject({ a: { id: 'c' }, label: 'Quand vous voulez' });
  });
  it('tout est fait : rien à ouvrir', () => expect(openStep([s('a', '10:00', true)], 'x', 'x', 600)).toBeNull());
});

describe('rowSignal', () => {
  const a = { done: false, notes: null, booking: null, crowd: null };
  const full = { level: 5, label: 'Bondée' };
  it('un seul signal, ce qui bloque d’abord', () => {
    expect(rowSignal({ ...a, booking: 'todo', crowd: full }, 1)?.text).toBe('À réserver');
    expect(rowSignal({ ...a, booking: 'booked', crowd: full }, 1)?.text).toBe('Affluence : bondée');
    expect(rowSignal({ ...a, booking: 'booked' }, 2)?.text).toBe('2 billets');
    expect(rowSignal({ ...a, booking: 'booked' })?.text).toBe('Réservé');
  });
  it('ventes pas encore ouvertes : la date, puis « À réserver »', () => {
    const soon = { ...a, booking: 'todo' as const, booking_opens_at: '2027-01-10T01:00:00Z' };
    expect(rowSignal(soon, 0, new Date('2027-01-01'))?.text).toMatch(/^Ventes le /);
    expect(rowSignal(soon, 0, new Date('2027-01-11'))?.text).toBe('À réserver');
  });
  it('se tait quand il n’y a rien à dire', () => {
    expect(rowSignal(a)).toBeNull();
    expect(rowSignal({ ...a, crowd: { level: 3, label: 'Fréquentée' } })).toBeNull();
    expect(rowSignal({ ...a, done: true, booking: 'todo' })).toBeNull();
  });
});
