import { useState } from 'react';
import { yen, type Expense } from '../lib/expenses';
import { receipt } from '../lib/receipt';
import Icon from './Icon';
import { longDay, type TripData } from './Trip';

/** Ticket de caisse d'une journée : il sort de la fente ligne par ligne. */
export default function Receipt({ d, day, items, onClose }: { d: TripData; day: string; items: Expense[]; onClose: () => void }) {
  const [run, setRun] = useState(0);
  const r = receipt(items, d.ctx.me.id, d.partnerName);
  const city = d.plans[day]?.city;
  const lines = 9 + r.items.length + r.refunds.length;
  const print = { ['--print' as string]: `${Math.min(lines * 130, 3200)}ms steps(${lines}, end)` };

  return (
    <div className="search-screen book-screen receipt-screen" role="dialog" aria-modal="true" aria-label={`Ticket du ${longDay(day)}`}>
      <header className="trip-head">
        <button className="icon-btn" onClick={onClose} aria-label="Fermer le ticket"><Icon name="back" /></button>
        <h1 style={{ flex: 1 }}>Ticket</h1>
        <button className="pill" style={{ flex: 'none' }} onClick={() => setRun(run + 1)}>Réimprimer</button>
      </header>
      <div className="slot">
        <div className="slot-out">
          <div className="receipt" key={run} style={print}>
            <h2>TripIsland</h2>
            <p className="receipt-top">{day.split('-').reverse().join('.')}{city ? ` · ${city}` : ''}</p>
            <ul>{r.items.map((x) => <li key={x.id}><span>{x.title}{x.note && <small>{x.note}</small>}</span><b>{yen(x.amount)}</b></li>)}</ul>
            <p className="receipt-total"><span>TOTAL</span><b>{yen(r.all)}</b></p>
            <ul>
              <li><span>Payé par toi</span><b>{yen(r.mine)}</b></li>
              <li><span>Payé par {d.partnerName}</span><b>{yen(r.theirs)}</b></li>
              <li className="receipt-due"><span>{r.due > 0 ? `${d.partnerName} te doit` : r.due < 0 ? `Tu dois à ${d.partnerName}` : 'Vous êtes quittes'}</span>{r.due !== 0 && <b>{yen(Math.abs(r.due))}</b>}</li>
            </ul>
            {r.refunds.length > 0 && <ul>{r.refunds.map((x) => <li key={x.id}><span>{x.title}</span><b>{yen(x.amount)}</b></li>)}</ul>}
            <p className="receipt-end">Pour cette journée seulement</p>
          </div>
        </div>
      </div>
    </div>
  );
}
