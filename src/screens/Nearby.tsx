import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { dirLink, fmtMin, type Leg } from '../lib/logic';
import { hhmm, minutesNow } from '../lib/now';
import { actOf, biteTitle, bites, wishes, type Bite, type Spot } from '../lib/food';
import { useHere } from '../lib/here';
import { useOffline } from '../lib/offline';
import Dish from './Dish';
import Order from './Order';
import Sheet from './Sheet';
import { useNow } from './NowHero';
import { longDay, type TripData } from './Trip';

const away = (l: Leg) => (l.mode === 'walking' ? `à ${fmtMin(l.minutes)} à pied` : `≈ ${fmtMin(l.minutes)} en transports`);
const place = (b: Bite) => ({ title: b.spot.house, address: b.spot.address, lat: null, lon: null }); // par le nom : Google Maps ouvre la bonne porte
const services = (b: Bite) => b.spot.hours.map(([a, z]) => `${hhmm(a)} à ${hhmm(z)}`).join(', puis ');
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

/** Pendant le voyage : le plat à manger ici et vos matchs tout près, d'après la position du téléphone. */
export default function Nearby(p: { d: TripData; today: string }) {
  const [order, setOrder] = useState<Spot | null>(null); // à part des cartes : la commande reste ouverte même si la maison quitte la liste (bientôt fermée)
  return <><Cards {...p} onOrder={setOrder} />{order && <Order spot={order} onClose={() => setOrder(null)} />}</>;
}

function Cards({ d, today, onOrder }: { d: TripData; today: string; onOrder: (s: Spot) => void }) {
  const { here, ask, busy, err, enable } = useHere();
  const offline = useOffline();
  const now = useNow();
  const [open, setOpen] = useState<string | null>(null); // plat ouvert
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const list = useMemo(() => (here ? bites(here, d.acts, now) : []), [here, d.acts, now]);
  const near = useMemo(() => (here ? wishes(here, { acts: d.acts, ideas: d.ideas, swipes: d.swipes, today }) : []), [here, d.acts, d.ideas, d.swipes, today]);
  const top = list[0], shown = list.find((b) => b.spot.id === open), wish = near[0];
  useEffect(() => { if (open && !shown) setOpen(null); }, [open, shown]);

  const taste = async (b: Bite) => {
    if (saving || offline) return;
    setFail(null);
    const act = actOf(b.spot, d.acts);
    if (act) { setOpen(null); d.toggleDone(act); return; } // déjà au programme : on le coche
    setSaving(true);
    // Lieu déjà connu : `geo_tried` évite une recherche Google payante.
    const { error } = await supabase.from('activities').insert({
      trip_id: d.trip.id, day: today, time: hhmm(minutesNow(new Date())), title: biteTitle(b.spot), tag: 'RESTAURANT', city: b.spot.city, address: b.spot.address,
      lat: b.spot.lat, lon: b.spot.lon, geo_tried: true, booking: 'none', done: true, done_at: new Date().toISOString(), created_by: d.ctx.me.id
    });
    setSaving(false);
    if (error) { setFail('Non enregistré. Vérifie le réseau et réessaie.'); return; }
    setOpen(null);
    d.reload();
  };

  if (ask) {
    return (
      <>
        <button className="todo-bar calm" disabled={busy} onClick={() => { setTried(true); enable(); }}>
          <div><b>Que faire là où vous êtes ?</b><small>Le plat du quartier et vos matchs tout près</small></div> <span>{busy ? 'Recherche…' : 'Activer ›'}</span>
        </button>
        {err && <p className="err" role="alert">{err}</p>}
      </>
    );
  }
  if (!top && !wish) return tried && here ? <p className="sub" role="status" style={{ margin: 0 }}>Position trouvée. Rien à vous proposer ici pour le moment.</p> : null;

  return (
    <>
      {top && (
        <article className="bite">
          <div className="bite-top">
            <div>
              <p className="bite-k">{top.near ? 'Ici, on mange ça' : `À ${top.spot.city}, on mange ça`}</p>
              <h2>{top.spot.dish}</h2>
              <p className="bite-w">Chez {top.spot.house}, {away(top.leg)}{top.opens != null && `, ouvre à ${hhmm(top.opens)}`}</p>
            </div>
            <span className="bite-pic"><Dish kind={top.spot.art} size={76} /></span>
          </div>
          <p>{top.spot.why}</p>
          <div className="row">
            <a className="pill dark" href={dirLink(place(top), null, top.leg.mode)} target="_blank" rel="noopener">Y aller</a>
            <button className="pill" onClick={() => setOpen(top.spot.id)}>Pourquoi ici</button>
          </div>
        </article>
      )}
      {wish && (
        <article className="bite">
          <p className="bite-k">Votre match, tout près</p>
          <h2>{wish.act.title}</h2>
          <p>Vous aviez dit oui tous les deux. C’est {away(wish.leg)}{wish.act.day && wish.act.day > today ? `, prévu ${longDay(wish.act.day)}` : ''}.</p>
          <div className="row">
            <a className="pill dark" href={dirLink(wish.act, null, wish.leg.mode)} target="_blank" rel="noopener">Y aller</a>
            <button className="pill" onClick={() => d.show(wish.act)}>Tout savoir</button>
          </div>
        </article>
      )}
      {shown && (
        <Sheet title={`${shown.spot.dish}, chez ${shown.spot.house}`} kicker={`${shown.spot.area}, ${away(shown.leg)}`} onClose={() => { setOpen(null); setFail(null); }}>
          <div className="bite-big"><Dish kind={shown.spot.art} size={130} /></div>
          <dl className="bite-facts">
            <div><dt>Le plat</dt><dd>{shown.spot.what}</dd></div>
            <div><dt>Pourquoi ici</dt><dd>{shown.spot.why}</dd></div>
            <div><dt>Bon à savoir</dt><dd>{shown.spot.hours.length ? `Ouvert de ${services(shown)}` : 'Horaires à vérifier'}{shown.spot.closed != null && `, fermé le ${DAYS[shown.spot.closed]}`}. {shown.spot.tip}</dd></div>
          </dl>
          {shown.near && <button className="btn hot" onClick={() => { setOpen(null); onOrder(shown.spot); }}>Commander ici</button>}
          <a className={shown.near ? 'btn ghost' : 'btn'} href={dirLink(place(shown), null, shown.leg.mode)} target="_blank" rel="noopener">Y aller</a>
          {!shown.near && <button className="btn ghost" onClick={() => { setOpen(null); onOrder(shown.spot); }}>Commander ici</button>}
          <button className="btn ghost" disabled={saving || offline} onClick={() => taste(shown)}>On l’a goûté</button>
          {fail && <p className="err" role="alert">{fail}</p>}
          {list.length > 1 && (
            <div className="bite-more">
              <p>Aussi à {shown.spot.city}</p>
              {list.filter((b) => b !== shown && b.spot.city === shown.spot.city).slice(0, 3).map((b) => (
                <button key={b.spot.id} onClick={() => setOpen(b.spot.id)}><Dish kind={b.spot.art} size={36} /><span><b>{b.spot.dish}</b><small>{b.spot.house}, {away(b.leg)}</small></span></button>
              ))}
            </div>
          )}
          <p className="sub" style={{ margin: 0, fontSize: 13 }}>Horaires relevés en décembre 2026, à vérifier avant d’y aller. Trajets estimés.</p>
        </Sheet>
      )}
    </>
  );
}
