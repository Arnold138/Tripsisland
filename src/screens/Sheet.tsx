import { useEffect, useRef, type ReactNode } from 'react';
import Icon from './Icon';

/** Fiche de lecture qui monte du bas : la croix reste en haut, même quand on défile. */
export default function Sheet({ title, kicker, onClose, children }: { title: string; kicker?: string; onClose: () => void; children: ReactNode }) {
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
    <>
      <div className="sheet-back" onClick={onClose} />
      <section ref={box} tabIndex={-1} className="sheet details" role="dialog" aria-modal="true" aria-label={title}>
        <button className="sheet-x" onClick={onClose} aria-label="Fermer la fiche"><Icon name="close" /></button>
        <header>{kicker && <p className="details-k">{kicker}</p>}<h2>{title}</h2></header>
        {children}
      </section>
    </>
  );
}
