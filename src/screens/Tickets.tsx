import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Activity, Ticket } from '../lib/supabase';
import { useOffline } from '../lib/offline';
import { addTicket, isPdf, removeTicket, ticketFile, ticketUrl } from '../lib/tickets';
import Icon from './Icon';

/** Billets en plein écran, sur fond blanc pour que le QR code passe au scanner. */
function TicketViewer({ title, tickets, onClose }: { title: string; tickets: Ticket[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  const [retry, setRetry] = useState(0);
  const t = tickets[Math.min(i, tickets.length - 1)];
  useEffect(() => {
    let live = true, local: string | null = null;
    setUrl(null); setErr(false);
    // Image : copie du téléphone d'abord. PDF : adresse temporaire, car l'iPhone l'ouvre dans sa propre visionneuse.
    const get = isPdf(t) ? ticketUrl(t) : ticketFile(t).then((b) => (b && live ? (local = URL.createObjectURL(b)) : null));
    get.catch(() => null).then((u) => { if (live) { setUrl(u); setErr(!u); } });
    return () => { live = false; if (local) URL.revokeObjectURL(local); };
  }, [t.id, retry]);

  return (
    <div className="ticket-view" role="dialog" aria-modal="true" aria-label={`Billets : ${title}`}>
      <header>
        <div><b>{title}</b><small>{tickets.length > 1 ? `${i + 1} sur ${tickets.length} · ` : ''}{t.name}</small></div>
        <button type="button" className="btn ghost sm" onClick={onClose}>Fermer</button>
      </header>
      <div className="ticket-stage">
        {err ? (
          <div className="empty"><p>{isPdf(t) ? 'Un PDF s’ouvre avec du réseau.' : 'Billet inaccessible. Vérifie ta connexion.'}</p><button type="button" className="pill" onClick={() => setRetry((n) => n + 1)}>Réessayer</button></div>
        ) : !url ? <p className="mono">Ouverture…</p>
          : isPdf(t) ? <a className="btn" href={url} target="_blank" rel="noopener noreferrer"><Icon name="ticket" /> Ouvrir le PDF</a>
            : <img src={url} alt={`Billet ${t.name}`} onError={() => setErr(true)} />}
      </div>
      {tickets.length > 1 && (
        <div className="row">
          <button type="button" className="btn ghost sm" disabled={i === 0} onClick={() => setI(i - 1)}>Précédent</button>
          <button type="button" className="btn sm" disabled={i === tickets.length - 1} onClick={() => setI(i + 1)}>Suivant</button>
        </div>
      )}
    </div>
  );
}

/** Bouton « Billet » sur la carte d'une activité. N'apparaît que s'il y en a un. */
export function TicketButton({ a, tickets }: { a: Activity; tickets: Ticket[] }) {
  const [open, setOpen] = useState(false);
  if (!tickets.length) return null;
  return (
    <>
      <div className="act2-actions">
        <button className="pill ticket-pill" onClick={() => setOpen(true)}>
          <Icon name="ticket" size={18} /> {tickets.length > 1 ? `Voir les ${tickets.length} billets` : 'Voir le billet'}
        </button>
      </div>
      {/* hors de la fiche : plein écran même quand elle défile */}
      {open && createPortal(<TicketViewer title={a.title} tickets={tickets} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

/** Dans la fiche : joindre, ouvrir ou enlever un billet. L'envoi est immédiat. */
export function TicketEditor({ activity, tickets, onChange }: { activity: Activity; tickets: Ticket[]; onChange: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const offline = useOffline();
  const [working, setBusy] = useState(false);
  const busy = working || offline;
  const [err, setErr] = useState<string | null>(null);
  const [sure, setSure] = useState<string | null>(null);
  const [view, setView] = useState<Ticket | null>(null);

  const add = async (files: File[]) => {
    setBusy(true); setErr(null);
    let first: string | null = null;
    for (const f of files) first = (await addTicket(activity, f).catch(() => 'Envoi impossible, réessaie.')) ?? first;
    setErr(first); setBusy(false); onChange();
  };
  const remove = async (t: Ticket) => {
    if (sure !== t.id) { setSure(t.id); return; } // deuxième appui pour confirmer
    setBusy(true); setErr(await removeTicket(t)); setBusy(false); setSure(null); onChange();
  };

  return (
    <div className="field">
      <label id="atk">Billets et QR codes</label>
      {tickets.map((t) => (
        <div key={t.id} className="ticket-row">
          <button type="button" className="ticket-open" onClick={() => setView(t)}><Icon name="ticket" size={18} /><span>{t.name}</span></button>
          <button type="button" className="ticket-del" disabled={busy} onClick={() => remove(t)} aria-label={`Supprimer ${t.name}`}>{sure === t.id ? 'Confirmer' : 'Supprimer'}</button>
        </div>
      ))}
      <button type="button" className="btn ghost sm" disabled={busy} onClick={() => input.current?.click()}><Icon name="plus" size={18} /> {working ? 'Un instant…' : 'Joindre un billet (image ou PDF)'}</button>
      <input ref={input} type="file" accept="image/*,application/pdf" multiple hidden aria-labelledby="atk"
        onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; if (f.length) add(f); }} />
      {err && <p className="err" role="alert" style={{ margin: 0 }}>{err}</p>}
      {view && <TicketViewer title={activity.title} tickets={[view]} onClose={() => setView(null)} />}
    </div>
  );
}
