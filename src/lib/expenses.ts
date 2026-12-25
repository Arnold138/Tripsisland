export type Expense = {
  id: string; trip_id: string; kind: 'expense' | 'refund'; title: string; amount: number;
  /** for_user vide = partagé moitié-moitié, sinon entièrement pour cette personne. */
  paid_by: string; for_user: string | null; day: string; created_at: string;
};

export const MAX_YEN = 100_000_000;
export const yen = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} ¥`;

/** Lit un montant en yens (« 1 200 », « ¥1,200 », chiffres japonais). Refuse les décimales plutôt que de se tromper. */
export function parseYen(input: string): number | null {
  const s = input.normalize('NFKC').replace(/[\s¥円]/g, '');
  if (!/^(\d+|\d{1,3}([.,]\d{3})+)$/.test(s)) return null;
  const n = Number(s.replace(/[.,]/g, ''));
  return n >= 1 && n <= MAX_YEN ? n : null;
}

/** Date du téléphone (AAAA-MM-JJ), et non la date UTC. */
export const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Solde vu par `me`, en yens entiers : positif = l'autre me doit, négatif = je lui dois.
 * Les moitiés sont additionnées avant l'arrondi, donc les deux téléphones affichent le même montant.
 */
export function balance(list: Expense[], me: string): number {
  let doubled = 0;
  for (const e of list) {
    if (e.for_user === e.paid_by) continue;
    doubled += (e.paid_by === me ? 1 : -1) * e.amount * (e.for_user ? 2 : 1);
  }
  return Math.trunc(doubled / 2) || 0;
}

/** Total dépensé et part avancée par chacun, sans compter les remboursements. */
export function totals(list: Expense[], me: string): { all: number; mine: number; theirs: number } {
  const spent = list.filter((e) => e.kind === 'expense');
  const mine = spent.filter((e) => e.paid_by === me).reduce((s, e) => s + e.amount, 0);
  const all = spent.reduce((s, e) => s + e.amount, 0);
  return { all, mine, theirs: all - mine };
}

/** Regroupe par jour, du plus récent au plus ancien. */
export function byDay(list: Expense[]): { day: string; items: Expense[]; total: number }[] {
  const g = new Map<string, Expense[]>();
  for (const e of [...list].sort((a, b) => b.day.localeCompare(a.day) || b.created_at.localeCompare(a.created_at))) g.set(e.day, [...(g.get(e.day) ?? []), e]);
  return [...g].map(([day, items]) => ({ day, items, total: totals(items, '').all }));
}
