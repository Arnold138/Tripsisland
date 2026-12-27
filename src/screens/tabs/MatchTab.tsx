import { useRef, useState } from 'react';
import { supabase, type Idea } from '../../lib/supabase';
import { useOffline } from '../../lib/offline';
import { paragraphs } from '../../lib/logic';
import Icon from '../Icon';
import Sheet from '../Sheet';
import SwipeCard from '../SwipeCard';
import type { Vote } from '../../lib/swipe';
import type { TripData } from '../Trip';

const CATS = ['Restaurant', 'Street food', 'Randonnée', 'Balade', 'Sortie', 'Bar', 'Shopping', 'Culture', 'Onsen', 'Nature', 'Atelier'];
const dayLabel = (d: string | null) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' }) : 'à placer');

export default function MatchTab({ d }: { d: TripData }) {
  const { trip, days, ideas, swipes, ctx, partnerName } = d;
  const me = ctx.me, partner = ctx.partner;
  const offline = useOffline();
  const [cats, setCats] = useState<string[]>([]);
  const [city, setCity] = useState('');
  const [ideaDay, setIdeaDay] = useState('');
  const [gen, setGen] = useState<string | null>(null);
  const [match, setMatch] = useState<Idea | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'idea' | 'yes' | 'new' | null>(null);
  const busyGen = useRef(false);
  const [fly, setFly] = useState<{ id: string; v: Vote } | null>(null); // carte en train de s'envoler
  const [sent, setSent] = useState<string[]>([]); // votes partis d'ici, avant que la base ne réponde
  const [back, setBack] = useState<string | null>(null); // idée reprise avec « Annuler », à revoter
  const [lastNo, setLastNo] = useState<Idea | null>(null);
  const [voteErr, setVoteErr] = useState(false);

  const voted = new Set(swipes.filter((s) => s.user_id === me.id).map((s) => s.idea_id));
  const waiting = ideas.filter((i) => !i.matched && (i.id === back || (!voted.has(i.id) && !sent.includes(i.id))));
  const queue = back ? [...waiting].sort((a, b) => Number(b.id === back) - Number(a.id === back)) : waiting;
  const current = queue[0];
  const partnerVote = (id: string) => swipes.find((s) => s.idea_id === id && s.user_id === partner?.id)?.vote;
  const myYes = ideas.filter((i) => !i.matched && swipes.some((s) => s.idea_id === i.id && s.user_id === me.id && s.vote === 'yes'));
  const matched = ideas.filter((i) => i.matched);

  // La carte est déjà sortie : la suivante est prête, l'enregistrement se fait derrière.
  const vote = async (i: Idea, v: Vote) => {
    const willMatch = v === 'yes' && partnerVote(i.id) === 'yes';
    setFly(null); setVoteErr(false);
    setSent((l) => [...l, i.id]);
    setBack((b) => (b === i.id ? null : b));
    setLastNo(v === 'no' ? i : null);
    const { error } = await supabase.from('swipes').upsert({ idea_id: i.id, user_id: me.id, vote: v });
    if (error) { // rien d'enregistré : la carte revient
      setSent((l) => l.filter((x) => x !== i.id));
      setLastNo((l) => (l?.id === i.id ? null : l));
      setVoteErr(true);
      return;
    }
    if (willMatch) setMatch(i);
    d.reload();
  };
  // Ajout direct au programme, sans attendre le oui de l'autre.
  const addNow = async (i: Idea) => {
    setAdding(i.id);
    await supabase.from('ideas').update({ matched: true }).eq('id', i.id);
    await supabase.from('activities').insert({
      trip_id: trip.id, day: i.day, title: i.title, notes: i.why, tag: i.tag, created_by: me.id,
      station: i.station, query: (i.query ?? i.title) + (i.city ? ' ' + i.city : '')
    });
    setAdding(null);
    d.reload();
  };
  const generate = async () => {
    if (busyGen.current) return; // un seul appel payant à la fois
    busyGen.current = true;
    setGen('Recherche d’idées…');
    const { data, error } = await supabase.functions.invoke('ideas', { body: { trip_id: trip.id, city: city.trim() || null, day: ideaDay || null, categories: cats } });
    let msg: string | null = data?.error ?? null;
    if (error) {
      try { msg = (await (error as { context?: Response }).context?.json())?.error ?? null; } catch { /* corps illisible */ }
      msg = msg ?? 'IA indisponible pour le moment, réessaie dans un instant.';
    }
    setGen(msg);
    busyGen.current = false;
    if (!msg) setSheet(null);
    d.reload();
  };

  const searching = !!gen?.startsWith('Recherche');
  const gone = fly?.id === current?.id && !!fly;
  const short = (t: string) => (t.length > 26 ? t.slice(0, 25) + '…' : t);

  return (
    <section className="tab-body match" aria-label="Match des idées">
      {current ? (
        <>
          <div className="swipe-room"><div className="swipe-stack">
          {queue.slice(0, 2).map((i, n) => (
          <SwipeCard key={i.id} front={n === 0} disabled={offline} fly={n === 0 && fly?.id === i.id ? fly.v : null} onFly={(v) => { setSheet(null); setFly({ id: i.id, v }); }} onVote={(v) => vote(i, v)}>
          <article className="idea">
            <div className="top">
              <span className="where-pill"><Icon name="pin" size={16} />{i.city ?? 'Lieu à préciser'}</span>
              <p>{i.title}</p>
            </div>
            <div className="body">
              {partnerVote(i.id) === 'yes' && <p className="their-yes"><Icon name="heart" size={18} />{partnerName} a déjà dit oui</p>}
              {(i.duration || i.price) && <p className="idea-facts">{[i.duration, i.price].filter(Boolean).join(' · ')}</p>}
              {i.why && <p className="idea-why">{i.why}</p>}
              <button className="step-more" tabIndex={n ? -1 : undefined} onClick={() => setSheet('idea')}>Tout savoir <Icon name="next" size={16} /></button>
            </div>
          </article>
          </SwipeCard>
          ))}
          </div></div>
          <div className="votes">
            <button className="vote" disabled={offline || gone} onClick={() => setFly({ id: current.id, v: 'no' })} aria-label="Pas pour nous"><Icon name="close" size={24} /><span>Non</span></button>
            <button className="vote yes" disabled={offline || gone} onClick={() => setFly({ id: current.id, v: 'yes' })} aria-label="On veut le faire"><Icon name="heart" size={24} stroke={2.4} /><span>Oui</span></button>
          </div>
        </>
      ) : (
        <div className="empty">
          <p>{ideas.length ? `Tu as tout vu. Quand ${partnerName} dit oui aussi, l’idée arrive dans son jour.` : 'Pas encore d’idées.'}</p>
          <button className="btn" style={{ marginTop: 14 }} onClick={() => setSheet('new')}>Trouver des idées</button>
        </div>
      )}

      {lastNo && !offline && (
        <button className="link-btn" style={{ alignSelf: 'center' }} onClick={() => { setBack(lastNo.id); setLastNo(null); }}>Annuler le non à « {short(lastNo.title)} »</button>
      )}
      {voteErr && <p className="err" role="alert" style={{ textAlign: 'center' }}>Ton vote n’est pas parti. La carte est revenue, réessaie.</p>}

      {(current || myYes.length > 0 || matched.length > 0) && (
        <section className="whole" aria-label="Vos idées">
          <button onClick={() => setSheet('yes')}><Icon name="heart" /><span>Tes oui</span><em>{myYes.length}</em><Icon name="next" size={16} /></button>
          {current && <button onClick={() => setSheet('new')}><Icon name="plus" /><span>Trouver d’autres idées</span><Icon name="next" size={16} /></button>}
        </section>
      )}

      {sheet === 'idea' && current && (
        <Sheet title={current.title} kicker={[current.city, current.tag && current.tag[0] + current.tag.slice(1).toLocaleLowerCase('fr')].filter(Boolean).join(' · ')} onClose={() => setSheet(null)}>
          {partnerVote(current.id) === 'yes' && <p className="their-yes"><Icon name="heart" size={18} />{partnerName} a déjà dit oui</p>}
          {current.why && <section className="block"><h3>Pourquoi y aller</h3>{paragraphs(current.why).map((p, k) => <p key={k}>{p}</p>)}</section>}
          {(current.duration || current.price) && <section className="block"><h3>Durée et prix</h3><p>{[current.duration, current.price].filter(Boolean).join(' · ')}</p></section>}
          <section className="block"><h3>Quand</h3><p>{current.day ? `Prévu ${dayLabel(current.day)}` : 'Le jour reste à choisir'}</p></section>
          {current.station && <section className="block"><h3>Départ conseillé</h3><p>{current.station}</p></section>}
        </Sheet>
      )}

      {sheet === 'yes' && (
        <Sheet title="Tes oui" kicker={matched.length ? `${matched.length} idée${matched.length > 1 ? 's' : ''} déjà dans le programme` : undefined} onClose={() => setSheet(null)}>
          {myYes.length === 0 && <p className="sub" style={{ margin: 0 }}>Rien en attente. Tes prochains oui arrivent ici.</p>}
          {myYes.map((i) => {
            const pv = partnerVote(i.id);
            return (
              <div key={i.id} className="yes-row">
                <span>
                  <b>{i.title}</b>
                  <small>{i.city ? i.city + ' · ' : ''}{dayLabel(i.day)}</small>
                  <small className={'state ' + (pv ?? '')}>{pv === 'no' ? `${partnerName} a dit non` : pv === 'yes' ? `${partnerName} a dit oui` : `En attente de ${partnerName}`}</small>
                </span>
                <button className="btn ghost sm" aria-label={`Ajouter ${i.title} au programme`} disabled={offline || adding === i.id} onClick={() => addNow(i)}>{adding === i.id ? '…' : 'Ajouter'}</button>
              </div>
            );
          })}
        </Sheet>
      )}

      {sheet === 'new' && (
        <Sheet title="Trouver des idées" onClose={() => setSheet(null)}>
          <section className="block"><h3>De quoi avez-vous envie ?</h3>
            <div className="chips">
              {CATS.map((c) => (
                <button key={c} className="chip" aria-pressed={cats.includes(c)} onClick={() => setCats((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]))}>{c}</button>
              ))}
            </div>
            <p>Sans choix, c’est un mélange.</p>
          </section>
          <div className="row">
            <div className="field" style={{ flex: 1, minWidth: 0 }}><label htmlFor="icity">Ville ou quartier</label>
              <input id="icity" className="input" list="icities" placeholder="Partout" value={city} onChange={(e) => setCity(e.target.value)} />
              <datalist id="icities">{[...new Set(ideas.map((i) => i.city).filter(Boolean))].map((c) => <option key={c!} value={c!} />)}</datalist></div>
            <div className="field" style={{ flex: 1, minWidth: 0 }}><label htmlFor="iday">Pour quel jour</label>
              <select id="iday" className="input" value={ideaDay} onChange={(e) => setIdeaDay(e.target.value)}>
                <option value="">N’importe quand</option>
                {days.map((x, i) => <option key={x} value={x}>J{i + 1} · {new Date(x + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</option>)}
              </select></div>
          </div>
          {gen && !searching && <p className="err" role="alert" style={{ margin: 0 }}>{gen}</p>}
          <button className="btn" onClick={generate} disabled={offline || searching}>{searching ? gen : 'Proposer 8 idées'}</button>
          <p className="details-k" style={{ textAlign: 'center' }}>Une seule recherche par appui, moins d’1 centime.</p>
        </Sheet>
      )}

      {match && (
        <div role="dialog" aria-label="C'est un match" className="match-full">
          <p className="mono" style={{ color: 'var(--accent)' }}>Vous avez dit oui tous les deux</p>
          <h2>C’est un match.</h2>
          <p style={{ color: '#D6D4CD', fontSize: 17 }}>{match.title} est ajouté {match.day ? 'au ' + dayLabel(match.day) : 'dans « À placer »'}.</p>
          <button className="btn" style={{ marginTop: 'auto', background: '#fff', color: 'var(--black)' }} onClick={() => { setMatch(null); d.go('days', match.day ?? null); }}>Voir dans le programme</button>
          <button className="btn ghost" style={{ background: 'transparent', color: '#fff', borderColor: '#4A4945' }} onClick={() => setMatch(null)}>Continuer à swiper</button>
        </div>
      )}
    </section>
  );
}
