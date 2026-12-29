import { useEffect, useRef, useState } from 'react';
import { createTask, type CreateOpts } from '../data/actions';
import { Icon, IconButton, toast, useCompact } from './primitives';

/** Ajout rapide : un titre, Entrée, c'est enregistré. Le champ garde le focus pour enchaîner. */
export function QuickAdd({ opts, placeholder = 'Ajouter une tâche', autoFocus }: { opts: CreateOpts; placeholder?: string; autoFocus?: boolean }) {
  const [v, setV] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (autoFocus) ref.current?.focus(); }, [autoFocus]);
  const submit = async () => {
    const title = v.trim();
    if (!title) return;
    setV(''); // vidé tout de suite : on peut enchaîner la saisie pendant l'enregistrement
    ref.current?.focus();
    try { await createTask(title, opts); } catch (e) { setV((cur) => cur || title); toast(`Non enregistré : ${(e as Error).message}`); }
  };
  return (
    <form className="byk-quickadd" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <span className="byk-quickadd__plus" aria-hidden><Icon name="plus" size={22} /></span>
      <input ref={ref} className="byk-quickadd__input" value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder}
        aria-label={placeholder} enterKeyHint="done" autoComplete="off" maxLength={300} />
      {v.trim() && <button type="submit" className="byk-btn byk-btn--accent byk-quickadd__go">Ajouter</button>}
    </form>
  );
}

/**
 * Ajout rapide adapté à l'écran : champ en bas en écran large ; en écran compact, bouton rond « + »
 * qui ouvre une feuille d'ajout (le titre seul, le reste se règle dans la fiche).
 */
export function QuickAddDock({ opts, placeholder = 'Ajouter une tâche' }: { opts: CreateOpts; placeholder?: string }) {
  const compact = useCompact();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  if (!compact) return <div className="byk-dock"><QuickAdd opts={opts} placeholder={placeholder} /></div>;
  if (!open) return <button type="button" className="byk-fab" aria-label={placeholder} title={placeholder} onClick={() => setOpen(true)}><Icon name="plus" size={26} /></button>;
  return (
    <div className="byk-qsheet" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="byk-qsheet__panel" role="dialog" aria-label={placeholder}>
        <div className="byk-qsheet__head"><span>Nouvelle tâche</span><IconButton icon="close" label="Fermer" onClick={() => setOpen(false)} /></div>
        <QuickAdd opts={opts} placeholder={placeholder} autoFocus />
      </div>
    </div>
  );
}
