import { useEffect, useRef, useState } from 'react';
import { useApp } from '../core/AppContext';
import { FUNCTIONS } from '../core/labels';
import { CAPTURE_TYPES, PILLARS } from '../domain/pillars';
import { useActiveSession } from '../core/hooks';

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
  const [kind, setKind] = useState('');
  const [pillar, setPillar] = useState('');
  const active = useActiveSession();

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
      // Une capture ne crée jamais d'obligation : elle va au SAS, quel que soit le type indiqué.
      await repo.create('thought', { text: content, origin: 'capture', status: 'inbox', captureType: kind || null, pillar: pillar || null, duringSessionId: active?.id ?? null });
      await db.drafts.delete(DRAFT_KEY);
      setText(''); setKind(''); setPillar('');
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
        <div className="byk-row">
          <label className="byk-field byk-field--inline"><span>Type (facultatif)</span>
            <select className="byk-input" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">Non précisé</option>
              {CAPTURE_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select></label>
          <label className="byk-field byk-field--inline"><span>Pilier (facultatif)</span>
            <select className="byk-input" value={pillar} onChange={(e) => setPillar(e.target.value)}>
              <option value="">Non précisé</option>
              {PILLARS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select></label>
        </div>
        {active && <p className="byk-muted byk-small">Session {FUNCTIONS.session.name} en cours : elle continue, cette pensée sera proposée au tri après la session.</p>}
        <p id="capture-help" className={error ? 'byk-error' : 'byk-muted'}>
          {error ?? 'Brouillon conservé automatiquement. Ctrl+Entrée pour enregistrer.'}
        </p>
        <div className="byk-toolbar">
          <button type="submit" className="byk-btn byk-btn--primary" disabled={saving}>Garder pour trier</button>
          <button type="button" className="byk-btn" onClick={onClose}>Plus tard (garder le brouillon)</button>
        </div>
      </form>
    </dialog>
  );
}
