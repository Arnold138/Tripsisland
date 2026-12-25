import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { balance, byDay, localDay, parseYen, totals, yen, type Expense } from '../lib/expenses';
import Icon from './Icon';
import { longDay, type TripData } from './Trip';

type Draft = { e: Expense | null; kind: Expense['kind'] };

/** Barre « Dépenses » de l'onglet Maintenant, avec son écran complet et sa fiche d'ajout. */
export default function Expenses({ d, past }: { d: TripData; past: boolean }) {
  const { trip, ctx, partnerName } = d;
  const me = ctx.me.id;
  const [list, setList] = useState<Expense[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('expenses').select('*').eq('trip_id', trip.id);
    setFailed(!!error);
    if (!error) setList(data as Expense[]);
  }, [trip.id]);

  useEffect(() => {
    load();
    const filter = `trip_id=eq.${trip.id}`;
    const ch = supabase.channel('expenses-' + trip.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'expenses', filter }, load)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'expenses', filter }, load)
      // Supabase ne sait pas filtrer les suppressions par voyage.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'expenses' }, load)
      .subscribe();
    const back = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', back);
    return () => { supabase.removeChannel(ch); document.removeEventListener('visibilitychange', back); };
  }, [trip.id, load]);

  if (past && !list?.length) return null;

  const bal = balance(list ?? [], me);
  const t = totals(list ?? [], me);
  const verdict = bal > 0 ? `${partnerName} te doit` : bal < 0 ? `Tu dois à ${partnerName}` : 'Vous êtes quittes';
  const summary = !list ? (failed ? 'Indisponibles pour le moment' : 'Chargement…')
    : !list.length ? 'Notez qui paie quoi, en yens' : bal ? `${verdict} ${yen(Math.abs(bal))}` : verdict;

  return (
    <>
      <div className="exp-bar">
        <button className="exp-open" onClick={() => setOpen(true)}><b>Dépenses</b><span>{summary}</span></button>
        <button className="icon-btn dark" onClick={() => setDraft({ e: null, kind: 'expense' })} aria-label="Ajouter une dépense"><Icon name="plus" /></button>
      </div>

      {open && (
        <div className="search-screen" role="dialog" aria-label="Dépenses">
          <header className="row" style={{ alignItems: 'center' }}>
            <h2 style={{ margin: 0, flex: 1, fontSize: 28, letterSpacing: '-.035em' }}>Dépenses</h2>
            <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Fermer les dépenses"><span aria-hidden="true" style={{ fontSize: 20 }}>✕</span></button>
          </header>

          {failed && <p className="err" role="alert">{list ? 'Pas de réseau : ces montants ne sont peut-être pas à jour.' : 'Dépenses indisponibles pour le moment.'} <button className="link-btn" onClick={load}>Réessayer</button></p>}
          {list && (
            <>
              <div className="hero">
                <p className="mono" style={{ color: '#B9B8B2', margin: 0 }}>{verdict}</p>
                <p className="big exp-big">{yen(Math.abs(bal))}</p>
                {t.all > 0 && <div className="exp-split" aria-hidden="true"><span style={{ width: `${(t.mine / t.all) * 100}%` }} /></div>}
                <p className="exp-paid"><span><i /> Toi {yen(t.mine)}</span><span><i className="partner" /> {partnerName} {yen(t.theirs)}</span></p>
                <p className="mono" style={{ color: '#B9B8B2', margin: 0 }}>Total du voyage : {yen(t.all)}</p>
              </div>
              <div className="row">
                {bal !== 0 && <button className="pill" onClick={() => setDraft({ e: null, kind: 'refund' })}><Icon name="undo" size={18} /> Rembourser</button>}
                <button className="pill dark" onClick={() => setDraft({ e: null, kind: 'expense' })}><Icon name="plus" size={18} /> Dépense</button>
              </div>
              {list.length === 0 && <div className="empty"><p>Ajoutez une dépense : l’app calcule qui doit combien à l’autre.</p></div>}
              {byDay(list).map((g) => (
                <section key={g.day}>
                  <div className="sec-head"><h2 className="exp-day">{longDay(g.day)}</h2>{g.total > 0 && <span className="mono">{yen(g.total)}</span>}</div>
                  <ul className="exp-list">
                    {g.items.map((x) => (
                      <li key={x.id}><button onClick={() => setDraft({ e: x, kind: x.kind })}>
                        <i className={x.paid_by === me ? '' : 'partner'} />
                        <span><b>{x.title}</b><small>{describe(x, me, partnerName)}</small></span>
                        <strong>{yen(x.amount)}</strong>
                      </button></li>
                    ))}
                  </ul>
                </section>
              ))}
            </>
          )}
        </div>
      )}
      {draft && <ExpenseSheet d={d} draft={draft} bal={bal} onClose={() => setDraft(null)} onSaved={() => { setDraft(null); load(); }} />}
    </>
  );
}

function describe(x: Expense, me: string, partnerName: string): string {
  const mine = x.paid_by === me;
  if (x.kind === 'refund') return mine ? `Toi à ${partnerName}` : `${partnerName} à toi`;
  const who = mine ? 'Payé par toi' : `Payé par ${partnerName}`;
  return `${who} · ${!x.for_user ? 'moitié-moitié' : x.for_user === me ? 'pour toi' : `pour ${partnerName}`}`;
}

function ExpenseSheet({ d, draft, bal, onClose, onSaved }: { d: TripData; draft: Draft; bal: number; onClose: () => void; onSaved: () => void }) {
  const me = d.ctx.me.id, partner = d.ctx.partner!.id;
  const { e, kind } = draft;
  const refund = kind === 'refund';
  // Identifiant fixé à l'ouverture : renvoyer après une coupure réseau ne crée pas de doublon.
  const [id] = useState(() => e?.id ?? crypto.randomUUID());
  const [amount, setAmount] = useState(e ? String(e.amount) : refund && bal ? String(Math.abs(bal)) : '');
  const [title, setTitle] = useState(e?.title ?? (refund ? 'Remboursement' : ''));
  const [paidBy, setPaidBy] = useState(e?.paid_by ?? (refund && bal > 0 ? partner : me));
  const [forUser, setForUser] = useState<string | null>(e?.for_user ?? null);
  const [day, setDay] = useState(e?.day ?? localDay());
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);

  const finish = (error: unknown, msg: string) => { setBusy(false); if (error) setErr(msg); else onSaved(); };
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    const n = parseYen(amount);
    if (!n) { setErr('Entre un montant en yens, sans décimales.'); return; }
    if (!day) { setErr('Choisis une date.'); return; }
    setBusy(true); setErr(null);
    const { error } = await supabase.from('expenses').upsert({
      id, trip_id: d.trip.id, kind, amount: n, title: title.trim() || (refund ? 'Remboursement' : 'Dépense'),
      paid_by: paidBy, for_user: refund ? (paidBy === me ? partner : me) : forUser, day
    });
    finish(error, 'Non enregistré. Vérifie le réseau et réessaie.');
  };
  const remove = async () => {
    if (!sure) { setSure(true); return; }
    setBusy(true);
    const { error } = await supabase.from('expenses').delete().eq('id', id);
    finish(error, 'Non supprimé. Vérifie le réseau et réessaie.');
  };

  const people: [string, string][] = [[me, 'Toi'], [partner, d.partnerName]];
  return (
    <>
      <div className="sheet-back over" onClick={onClose} />
      <form className="sheet over" onSubmit={save} aria-label={refund ? 'Remboursement' : 'Dépense'}>
        <h2>{refund ? 'Remboursement' : e ? 'Modifier la dépense' : 'Nouvelle dépense'}</h2>
        <div className="field"><label htmlFor="xa">Montant en yens</label>
          <input id="xa" className="input exp-amount" inputMode="numeric" autoComplete="off" placeholder="0" autoFocus={!e && !refund} value={amount} onChange={(ev) => setAmount(ev.target.value)} /></div>
        {!refund && <div className="field"><label htmlFor="xt">Quoi</label>
          <input id="xt" className="input" maxLength={120} placeholder="Ramen, métro, musée…" value={title} onChange={(ev) => setTitle(ev.target.value)} /></div>}
        <div className="field"><label id="xp">{refund ? 'Qui rembourse' : 'Payé par'}</label>
          <div className="tabs" role="group" aria-labelledby="xp">
            {people.map(([v, l]) => <button type="button" key={v} aria-pressed={paidBy === v} onClick={() => setPaidBy(v)}>{l}</button>)}
          </div></div>
        {!refund && <div className="field"><label id="xf">Pour qui</label>
          <div className="tabs" role="group" aria-labelledby="xf">
            {([[null, 'Nous deux'], ...people] as [string | null, string][]).map(([v, l]) => <button type="button" key={v ?? 'both'} aria-pressed={forUser === v} onClick={() => setForUser(v)}>{l}</button>)}
          </div></div>}
        <div className="field"><label htmlFor="xd">Date</label>
          <input id="xd" className="input" type="date" value={day} onChange={(ev) => setDay(ev.target.value)} /></div>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
        {e && <button type="button" className="btn danger sm" disabled={busy} onClick={remove}>{sure ? 'Confirmer la suppression' : 'Supprimer'}</button>}
      </form>
    </>
  );
}
