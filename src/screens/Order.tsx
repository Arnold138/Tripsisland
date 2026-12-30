import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Spot } from '../lib/food';
import { BILL, MENUS, MOST, howMany, phrase, type Phrase, type Without } from '../lib/order';
import Icon from './Icon';
import Sheet from './Sheet';

const Bits = ({ of }: { of: string[] }) => <>{of.map((b, i) => <span key={i}>{b}</span>)}</>;

/** La phrase en grand : le haut est tourné vers le vendeur, le bas se lit de notre côté. */
function Show({ p, onClose, children }: { p: Phrase; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  return (
    <section ref={box} tabIndex={-1} className="say" role="dialog" aria-modal="true" aria-label="La phrase en japonais">
      <div className="say-them" lang="ja">
        <p className="say-main"><Bits of={p.main} /></p>
        {p.more.map((m) => <p key={m.join('')}><Bits of={m} /></p>)}
      </div>
      <div className="say-me">
        <p className="sub">Tu peux aussi le dire</p>
        <p className="say-yomi">{p.say}</p>
        <p className="sub">{p.fr}</p>
        <div className="row">{children}</div>
      </div>
    </section>
  );
}

/** Commander ici : trois réglages, puis la phrase. Rien n'est enregistré, tout marche sans réseau. */
export default function Order({ spot, onClose }: { spot: Spot; onClose: () => void }) {
  const m = MENUS[spot.id];
  const [count, setCount] = useState(m.unit === 'bag' ? 1 : 2);
  const [away, setAway] = useState(false);
  const [without, setWithout] = useState<Without[]>([]);
  const [step, setStep] = useState<'set' | 'order' | 'bill'>('set');

  if (step === 'bill') return <Show key="bill" p={BILL} onClose={() => setStep('order')}><button className="pill" onClick={() => setStep('order')}>Retour</button><button className="pill dark" onClick={onClose}>Fermer</button></Show>;
  if (step === 'order') {
    return (
      <Show key="order" p={phrase(m, { count, away, without })} onClose={() => setStep('set')}>
        <button className="icon-btn" onClick={() => setStep('set')} aria-label="Changer la commande"><Icon name="back" /></button>
        <button className="pill" onClick={() => setStep('bill')}>L’addition</button>
        <button className="pill dark" onClick={onClose}>C’est commandé</button>
      </Show>
    );
  }
  return (
    <Sheet title={`Commander chez ${spot.house}`} kicker={spot.dish} onClose={onClose}>
      <div className="field" role="group" aria-label={`Combien ${howMany(m)}`}>
        <label>Combien {howMany(m)}</label>
        <div className="stepper">
          <button disabled={count <= 1} onClick={() => setCount(count - 1)} aria-label="Un de moins"><Icon name="minus" size={24} /></button>
          <b aria-live="polite">{count}</b>
          <button disabled={count >= MOST} onClick={() => setCount(count + 1)} aria-label="Un de plus"><Icon name="plus" size={24} /></button>
        </div>
      </div>
      {m.away && (
        <div className="field" role="group" aria-label="Où vous mangez">
          <label>Où vous mangez</label>
          <div className="row">
            <button className="pill pick" aria-pressed={!away} onClick={() => setAway(false)}>Sur place</button>
            <button className="pill pick" aria-pressed={away} onClick={() => setAway(true)}>À emporter</button>
          </div>
        </div>
      )}
      {m.without && (
        <div className="field" role="group" aria-label="Sans">
          <label>Sans</label>
          <div className="chips">
            {m.without.map((x) => <button key={x.jp} className="chip" aria-pressed={without.includes(x)} onClick={() => setWithout(without.includes(x) ? without.filter((y) => y !== x) : [...without, x])}>{x.fr}</button>)}
          </div>
          <p className="sub order-note">Pour une allergie, cette phrase ne suffit pas.</p>
        </div>
      )}
      {m.note && <p className="sub order-note">{m.note}</p>}
      <button className="btn" onClick={() => setStep('order')}>Voir la phrase</button>
    </Sheet>
  );
}
