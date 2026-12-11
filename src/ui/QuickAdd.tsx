import { useRef, useState } from 'react';
import { createTask, type CreateOpts } from '../data/actions';
import { Icon, toast } from './primitives';

/** Ajout rapide : un titre, Entrée, c'est enregistré. Le champ garde le focus pour enchaîner. */
export function QuickAdd({ opts, placeholder = 'Ajouter une tâche' }: { opts: CreateOpts; placeholder?: string }) {
  const [v, setV] = useState('');
  const ref = useRef<HTMLInputElement>(null);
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
