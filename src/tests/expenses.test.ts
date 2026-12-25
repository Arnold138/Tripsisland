import { describe, expect, it } from 'vitest';
import { balance, byDay, localDay, parseYen, totals, type Expense } from '../lib/expenses';

let n = 0;
const e = (paid_by: string, amount: number, for_user: string | null = null, kind: Expense['kind'] = 'expense', day = '2027-02-24'): Expense =>
  ({ id: String(++n), trip_id: 't', kind, title: 'x', amount, paid_by, for_user, day, created_at: `2027-02-24T00:00:${String(n).padStart(2, '0')}Z` });

describe('dépenses', () => {
  it('partage moitié-moitié et donne le même montant des deux côtés', () => {
    const l = [e('a', 3000), e('b', 1000)];
    expect(balance(l, 'a')).toBe(1000);
    expect(balance(l, 'b')).toBe(-1000);
  });
  it('additionne les moitiés de yen avant d’arrondir', () => {
    expect(balance([e('a', 101), e('a', 101)], 'a')).toBe(101);
    expect(balance([e('a', 101)], 'a')).toBe(50);
    expect(balance([e('a', 101)], 'b')).toBe(-50);
  });
  it('compte en entier ce qui est pour l’autre, et rien de ce qui est pour soi', () => {
    expect(balance([e('a', 800, 'b')], 'a')).toBe(800);
    expect(balance([e('a', 800, 'a')], 'a')).toBe(0);
  });
  it('un remboursement solde la dette sans gonfler le total', () => {
    const l = [e('a', 3000), e('b', 1500, 'a', 'refund')];
    expect(balance(l, 'a')).toBe(0);
    expect(Object.is(balance(l, 'b'), 0)).toBe(true);
    expect(totals(l, 'a')).toEqual({ all: 3000, mine: 3000, theirs: 0 });
  });
  it('lit les montants et refuse les décimales', () => {
    expect(parseYen('1 200')).toBe(1200);
    expect(parseYen('¥1,200')).toBe(1200);
    expect(parseYen('１２００円')).toBe(1200);
    for (const bad of ['', '0', '12.50', '-5', 'abc', '1e5', '999999999']) expect(parseYen(bad)).toBeNull();
  });
  it('regroupe par jour, le plus récent en premier', () => {
    const g = byDay([e('a', 100, null, 'expense', '2027-02-23'), e('a', 200, null, 'expense', '2027-02-25'), e('b', 50, 'a', 'refund', '2027-02-25')]);
    expect(g.map((x) => [x.day, x.items.length, x.total])).toEqual([['2027-02-25', 2, 200], ['2027-02-23', 1, 100]]);
  });
  it('utilise la date du téléphone', () => {
    expect(localDay(new Date(2027, 1, 24, 0, 30))).toBe('2027-02-24');
  });
});
