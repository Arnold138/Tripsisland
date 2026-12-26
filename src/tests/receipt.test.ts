import { describe, expect, it } from 'vitest';
import type { Expense } from '../lib/expenses';
import { receipt } from '../lib/receipt';

const e = (id: string, paid_by: string, amount: number, for_user: string | null = null, kind: Expense['kind'] = 'expense'): Expense =>
  ({ id, trip_id: 't', kind, title: id, amount, paid_by, for_user, day: '2027-02-24', created_at: `2027-02-24T0${id}:00:00Z` });

describe('ticket du jour', () => {
  const list = [e('3', 'b', 800, 'a'), e('1', 'a', 3000), e('2', 'b', 500, 'a', 'refund')];
  it('garde l’ordre des achats et sépare les remboursements', () => {
    const r = receipt(list, 'a', 'Bea');
    expect(r.items.map((x) => [x.id, x.note])).toEqual([['1', null], ['3', 'pour toi']]);
    expect(r.refunds).toEqual([{ id: '2', title: 'Rendu par Bea', amount: 500 }]);
    expect([r.all, r.mine, r.theirs]).toEqual([3800, 3000, 800]);
  });
  it('donne le même dû des deux côtés, sans les remboursements', () => {
    expect(receipt(list, 'a', 'Bea').due).toBe(700);
    expect(receipt(list, 'b', 'Al').due).toBe(-700);
  });
});
