import { useEffect, useRef, useState } from 'react';
import { useApp } from '../core/AppContext';
import { FUNCTIONS } from '../core/labels';

const DRAFT_KEY = 'capture';

/**
 * ÉCLAIR — capture universelle. Seul le texte est obligatoire.
 * Le brouillon est enregistré en continu dans IndexedDB : il survit à une fermeture,
 * un pliage/dépliage, un changement de thème ou une mise à jour.
 */
export function CaptureDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { db, repo } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void db.drafts.get(DRAFT_KEY).then((d) => { if (d && typeof d.value === 'string') setText(d.value); setLoaded(true); });
  }, [db]);

  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => { void db.drafts.put({ key: DRAFT_KEY, value: text, updatedAt: new Date().toISOString() }); }, 250);
    return () => clearTimeout(t);
  }, [text, loaded, db]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { d.showModal(); setTimeout(() => area.current?.focus(), 30); }
    if (!open && d.open) d.close();
  }, [open]);

  async function save() {
    const content = text.trim();
    if (!content) { setError('Écris quelque chose avant d’enregistrer.'); return; }
    setSaving(true); setError(null);
    try {
      await repo.create('thought', { text: content, origin: 'capture', status: 'inbox' });
      await db.drafts.delete(DRAFT_KEY);
      setText('');
      onClose();
    } catch (e) {
      // Échec d'enregistrement : le contenu reste affiché et dans le brouillon.
      setError(`Non enregistré : ${(e as Error).message}. Ton texte est conservé.`);
    } finally { setSaving(false); }
  }

  return (
    <dialog ref={ref} className="byk-dialog" aria-labelledby="capture-title" onClose={onClose}
      onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <form method="dialog" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <h2 id="capture-title" className="byk-heading">{FUNCTIONS.capture.name} · Une pensée ?</h2>
        <label className="byk-field">
          <span>Texte original</span>
          <textarea ref={area} className="byk-input" rows={5} value={text} placeholder="Écris, tu pourras classer plus tard."
            onChange={(e) => setText(e.target.value)} aria-invalid={Boolean(error)} aria-describedby="capture-help"
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void save(); } }} />
        </label>
        <p id="capture-help" className={error ? 'byk-error' : 'byk-muted'}>
          {error ?? 'Brouillon conservé automatiquement. Ctrl+Entrée pour enregistrer.'}
        </p>
        <div className="byk-toolbar">
          <button type="submit" className="byk-btn byk-btn--primary" disabled={saving}>Enregistrer dans le SAS</button>
          <button type="button" className="byk-btn" onClick={onClose}>Plus tard (garder le brouillon)</button>
        </div>
      </form>
    </dialog>
  );
}
