import { describe, expect, it } from 'vitest';
import { arrival } from '../../supabase/functions/push/journey';
import type { Act } from '../../supabase/functions/push/missing';
import { arrivalNotice, countdownNotice, expenseNotice, stampNotice } from '../../supabase/functions/push/text';

const plans = ['Vol', 'Tokyo', 'Tokyo', 'Kamakura', 'Kyoto', 'Kyoto', 'Kyoto', 'Départ'].map((city, i) => ({ day: `2027-03-0${i + 1}`, city }));
const act = (day: number, title: string, tag: string | null = null, more: Partial<Act> = {}): Act => ({ day: `2027-03-0${day}`, title, tag, notes: null, done: false, ...more });
const day = (n: number) => `2027-03-0${n}`;

describe('arrivée dans une ville', () => {
  it('ne prévient qu’à l’arrivée d’un vrai séjour, pas pour une excursion ni un vol', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].filter((n) => arrival(plans, [], [], day(n)))).toEqual([2, 5]);
  });
  it('dit ce qui n’est pas réservé, les jours libres et les idées, et ouvre le bon jour', () => {
    const a = arrival(plans, [act(5, 'Machiya', 'LOGEMENT'), act(6, 'Cérémonie du thé', null, { booking: 'todo' })], [{ city: 'Gion, Kyoto' }, { city: 'Kyoto' }, { city: 'Tokyo' }], day(5))!;
    expect(a).toMatchObject({ free: [day(7)], ideas: 2, planned: 1 });
    expect(arrivalNotice(a, 't')).toEqual({ title: 'Vous voilà à Kyoto', body: 'À réserver : Cérémonie du thé. Rien de prévu dimanche 7 mars, et 2 idées vous attendent dans Match.', trip: 't', tab: 'days', day: day(6) });
  });
  it('reste positif quand tout est prêt', () => {
    const a = arrival(plans, [act(6, 'Kiyomizu-dera'), act(7, 'Fushimi Inari')], [], day(5))!;
    expect(arrivalNotice(a, 't')).toMatchObject({ body: 'Tout est prêt : 2 sorties prévues en 3 jours.', tab: 'line' });
  });
});

describe('textes des nouveautés', () => {
  it('adapte une dépense à la personne prévenue', () => {
    const e = { kind: 'expense', title: 'Tempura', amount: 8400, paid_by: 'a', for_user: null, day: day(2) };
    expect(expenseNotice('Léa Martin', e, 'b', 't')).toMatchObject({ title: 'Tempura : 8\u202f400 ¥', body: 'Payé par Léa, à partager moitié-moitié. Touche pour voir le ticket du jour.', tab: 'expenses', day: day(2) });
    expect(expenseNotice('Léa', { ...e, paid_by: 'b', for_user: 'a' }, 'b', 't').body).toContain('Payé par toi, pour Léa.');
    expect(expenseNotice(null, { ...e, kind: 'refund', for_user: 'b' }, 'b', 't').body).toBe('Ton binôme t’a remboursé.');
  });
  it('annonce le tampon et le compte à rebours', () => {
    expect(stampNotice('Léa', { title: 'Sensō-ji' }, 't').body).toBe('Sensō-ji, c’est fait (coché par Léa).');
    const t = { id: 't', title: 'Japon', start_date: '2027-02-22' };
    expect(countdownNotice(t, '2027-02-15')!.title).toBe('Japon : plus que 7 jours');
    expect(countdownNotice(t, '2027-02-21')!.title).toBe('Japon : c’est demain');
    expect(countdownNotice(t, '2027-02-22')).toBeNull();
  });
});
