import { balance, totals, type Expense } from './expenses';

export type Receipt = {
  items: { id: string; title: string; amount: number; note: string | null }[];
  refunds: { id: string; title: string; amount: number }[];
  all: number; mine: number; theirs: number;
  /** Ce que l'autre me doit pour ces achats (négatif = je lui dois), remboursements non compris. */
  due: number;
};

/** Prépare le ticket d'une journée, dans l'ordre où les dépenses ont été notées. */
export function receipt(list: Expense[], me: string, partnerName: string): Receipt {
  const sorted = [...list].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const spent = sorted.filter((e) => e.kind === 'expense');
  return {
    items: spent.map((e) => ({ id: e.id, title: e.title, amount: e.amount, note: !e.for_user ? null : e.for_user === me ? 'pour toi' : `pour ${partnerName}` })),
    refunds: sorted.filter((e) => e.kind === 'refund').map((e) => ({ id: e.id, title: e.paid_by === me ? `Rendu à ${partnerName}` : `Rendu par ${partnerName}`, amount: e.amount })),
    ...totals(spent, me),
    due: balance(spent, me)
  };
}
