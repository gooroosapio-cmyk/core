import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { useToday } from '../core/hooks';
import { buildFullExport, download } from '../core/exporter';
import { buildArchive, isZip, readArchive, restoreFiles } from '../core/archive';
import { eventsCsv, indicatorsCsv, knowledgeMarkdown, occurrencesCsv } from '../core/exports';
import { applyImport, planImport, type ImportMode, type ImportPlan, type ItemAction } from '../core/importer';
import { loadCtx } from '../core/prisme';
import { setMeta } from '../db/db';
import { fmtDateTime } from '../ui/format';

const ACTION_LABEL: Record<ItemAction, string> = { create: 'À créer', identical: 'Identiques (rien à faire)', update: 'Remplacés par la sauvegarde', conflict: 'Différents : version actuelle conservée', skip: 'Ignorés' };
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');

/** Sauvegarde et restauration (§15.4, SYN-10, T45, T46, UX-14). */
export function BackupPage() {
  const { db, repo, userId } = useApp();
  const today = useToday();
  const localCount = useLiveQuery(() => db.objects.filter((o) => !o.deleted).count(), [db]);
  const [text, setText] = useState<string | null>(null);
  const [files, setFiles] = useState<Map<string, Uint8Array> | null>(null);
  const [fileName, setFileName] = useState('');
  const [mode, setMode] = useState<ImportMode>('merge');
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [backedUp, setBackedUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function exportFull() {
    const data = await buildFullExport(db, userId);
    download(`byakugan-export-${stamp()}.json`, JSON.stringify(data, null, 2));
    await setMeta(db, 'lastExportAt', new Date().toISOString());
    setBackedUp(true);
  }
  async function exportArchive() {
    setBusy(true); setMsg(null);
    try {
      const a = await buildArchive(db, userId);
      download(`byakugan-archive-${stamp()}.zip`, new Blob([a.zip as BlobPart], { type: 'application/zip' }));
      await setMeta(db, 'lastExportAt', new Date().toISOString());
      setBackedUp(true);
      setMsg(`Archive créée : ${a.included} fichier(s) inclus${a.serverOnly ? ` · ${a.serverOnly} fichier(s) seulement sur le serveur, non inclus (ouvre-les une fois pour les garder sur l'appareil)` : ''}${a.absent ? ` · ${a.absent} fichier(s) absent(s) de cet appareil et jamais envoyé(s), non inclus` : ''}.`);
    } catch (e) { setMsg(`Archive non créée : ${(e as Error).message}`); }
    setBusy(false);
  }
  async function readFile(f: File) {
    setFileName(f.name); setMsg(null); setFiles(null); setPlan(null);
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (isZip(bytes)) {
      try { const a = readArchive(bytes); setFiles(a.files); setText(a.text); void analyse(a.text, mode); }
      catch (e) { setText(null); setMsg((e as Error).message); }
    } else { const t = new TextDecoder().decode(bytes); setText(t); void analyse(t, mode); }
  }
  async function exportOther(kind: 'indicateurs' | 'evenements' | 'occurrences' | 'connaissances') {
    const objs = await db.objects.toArray();
    if (kind === 'connaissances') return download(`byakugan-connaissances-${stamp()}.md`, knowledgeMarkdown(objs), 'text/markdown');
    const csv = kind === 'indicateurs' ? indicatorsCsv(await loadCtx(repo, today)) : kind === 'evenements' ? eventsCsv(objs, today) : occurrencesCsv(objs);
    download(`byakugan-${kind}-${stamp()}.csv`, csv, 'text/csv');
  }
  async function analyse(t: string, m: ImportMode) {
    setBusy(true); setMsg(null);
    try { setPlan(await planImport(repo, t, m)); } finally { setBusy(false); }
  }
  async function apply() {
    if (!plan) return;
    const n = plan.counts.create + plan.counts.update;
    if (!window.confirm(`${plan.counts.create} objet(s) seront créés${plan.counts.update ? ` et ${plan.counts.update} remplacés par la version de la sauvegarde` : ''}. Rien ne sera supprimé. Continuer ?`)) return;
    setBusy(true);
    try {
      const r = await applyImport(repo, plan);
      let fileNote = '';
      if (files) {
        const f = await restoreFiles(repo, plan, files);
        fileNote = ` Fichiers : ${f.restored} remis sur l'appareil${f.already ? `, ${f.already} déjà présent(s)` : ''}${f.altered.length ? `, ${f.altered.length} refusé(s) car altéré(s) (${f.altered.join(', ')})` : ''}${f.missing ? `, ${f.missing} absent(s) de l'archive` : ''}.`;
      }
      setMsg(`Import terminé : ${r.created} créé(s), ${r.updated} remplacé(s). Séries, taux et indicateurs sont recalculés automatiquement. Les changements partiront à la prochaine synchronisation.${fileNote}`);
      if (n > 0 && text) setPlan(await planImport(repo, text, mode));
    } catch (e) { setMsg(`Import interrompu : ${(e as Error).message}. Aucune écriture partielle (transaction annulée).`); }
    setBusy(false);
  }

  const needCopy = (localCount ?? 0) > 0 && !!plan && (plan.counts.update > 0 || mode === 'restore');
  const canApply = !!plan && plan.errors.length === 0 && plan.counts.create + plan.counts.update > 0 && (!needCopy || backedUp) && !busy;

  return (
    <div className="byk-stack">
      <header>
        <p className="byk-small"><Link to="/reglages">Réglages</Link> › Sauvegarde</p>
        <h1 className="byk-heading">Sauvegarde et restauration</h1>
        <p className="byk-muted">Tout fonctionne hors ligne. Le stockage de l'appareil n'est pas une sauvegarde : garde une copie JSON hors du téléphone.</p>
      </header>

      <section className="byk-card" aria-labelledby="exp">
        <h2 id="exp" className="byk-heading byk-heading--sm">Exporter</h2>
        <button className="byk-btn byk-btn--primary" onClick={() => void exportFull()}>Export complet (JSON, restaurable)</button>
        <p className="byk-muted byk-small">Tous les objets, y compris corbeille, historiques, versions, préférences et l'état des pièces jointes (les fichiers eux-mêmes ne sont pas inclus). Empreinte SHA-256 vérifiée à l'import.</p>
        <button className="byk-btn" disabled={busy} onClick={() => void exportArchive()}>Archive avec fichiers (ZIP, restaurable)</button>
        <p className="byk-muted byk-small">Le même export complet, plus les fichiers joints présents sur cet appareil. Chaque fichier est vérifié par son empreinte à la restauration.</p>
        <h3 className="byk-sub">Exports partiels (lecture, tableur)</h3>
        <div className="byk-toolbar">
          <button className="byk-btn" onClick={() => void exportOther('indicateurs')}>Indicateurs (CSV)</button>
          <button className="byk-btn" onClick={() => void exportOther('evenements')}>Journal des événements (CSV)</button>
          <button className="byk-btn" onClick={() => void exportOther('occurrences')}>Occurrences de routines (CSV)</button>
          <button className="byk-btn" onClick={() => void exportOther('connaissances')}>Connaissances (Markdown)</button>
        </div>
        <p className="byk-muted byk-small">CSV : séparateur « ; », UTF-8, virgule décimale. Un jour sans donnée n'a pas de ligne (jamais de zéro inventé). Ces fichiers ne servent pas à restaurer.</p>
      </section>

      <section className="byk-card" aria-labelledby="imp">
        <h2 id="imp" className="byk-heading byk-heading--sm">Importer une sauvegarde</h2>
        <label className="byk-btn">Choisir une sauvegarde (JSON ou ZIP)<input type="file" accept=".json,application/json,.zip,application/zip" hidden onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; void readFile(f); e.target.value = ''; }} /></label>
        {fileName && <span className="byk-small"> {fileName}{files ? ` · archive, ${files.size} fichier(s) joint(s)` : ''}</span>}
        <fieldset className="byk-fieldset"><legend>Mode</legend>
          <label className="byk-radio"><input type="radio" name="mode" checked={mode === 'merge'} onChange={() => { setMode('merge'); if (text) void analyse(text, 'merge'); }} /> <span><strong>Fusionner</strong><br /><span className="byk-muted byk-small">Ajoute ce qui manque ; en cas de différence, ta version actuelle est gardée.</span></span></label>
          <label className="byk-radio"><input type="radio" name="mode" checked={mode === 'restore'} onChange={() => { setMode('restore'); if (text) void analyse(text, 'restore'); }} /> <span><strong>Restaurer</strong><br /><span className="byk-muted byk-small">Ajoute ce qui manque et remet la version de la sauvegarde sur les objets qui diffèrent. Les objets créés depuis restent.</span></span></label>
        </fieldset>
        <p className="byk-small">Sur un compte déjà synchronisé, synchronise d'abord cet appareil (<Link to="/sync">Synchronisation</Link>) : l'import compare avec les données présentes ici. Une différence avec une version plus récente du serveur apparaît comme conflit à résoudre, jamais comme écrasement.</p>
        <p className="byk-muted byk-small">Aucun mode ne supprime de données. Un objet purgé définitivement n'est pas ressuscité. Importer deux fois le même fichier ne crée pas de doublon.</p>
      </section>

      {busy && <p role="status">Analyse…</p>}
      {plan && (
        <section className="byk-card" aria-labelledby="prev" aria-live="polite">
          <h2 id="prev" className="byk-heading byk-heading--sm">Aperçu (rien n'est encore modifié)</h2>
          {plan.errors.length > 0 ? <ul className="byk-list">{plan.errors.map((e) => <li key={e} className="byk-error">{e}</li>)}</ul> : (
            <>
              <dl className="byk-dl">
                <dt>Sauvegarde du</dt><dd>{plan.exportedAt ? fmtDateTime(plan.exportedAt) : 'Inconnu'}{plan.app ? ` · version ${plan.app}` : ''}</dd>
                <dt>Intégrité</dt><dd>{{ ok: 'Empreinte vérifiée', mismatch: 'Empreinte différente : fichier modifié', absent: 'Non vérifiable' }[plan.checksum]}</dd>
                <dt>Compte</dt><dd>{plan.sameOwner ? 'Ce compte' : 'Un autre compte (identifiants convertis)'}</dd>
                <dt>Sur cet appareil</dt><dd>{localCount ?? '…'} objet(s)</dd>
              </dl>
              <table className="byk-table"><caption className="byk-sr-only">Simulation de l'import</caption><thead><tr><th scope="col">Résultat</th><th scope="col">Objets</th></tr></thead>
                <tbody>{(Object.keys(ACTION_LABEL) as ItemAction[]).map((a) => <tr key={a}><th scope="row">{ACTION_LABEL[a]}</th><td>{plan.counts[a]}</td></tr>)}
                  <tr><th scope="row">Lignes invalides (isolées)</th><td>{plan.lineErrors.length}</td></tr></tbody></table>
              {plan.warnings.map((w) => <p key={w} className="byk-warning">{w}</p>)}
              {plan.lineErrors.length > 0 && <details className="byk-more" open><summary>Erreurs ligne par ligne ({plan.lineErrors.length})</summary><ul className="byk-list">{plan.lineErrors.slice(0, 200).map((e) => <li key={e} className="byk-small">{e}</li>)}</ul></details>}
              {plan.items.some((i) => i.action !== 'identical') && (
                <details className="byk-more"><summary>Détail par objet</summary>
                  <ul className="byk-list">{plan.items.filter((i) => i.action !== 'identical').slice(0, 300).map((i) => <li key={i.srcId} className="byk-small"><strong>{ACTION_LABEL[i.action]}</strong> · {i.type} · {i.title || i.id.slice(0, 8)}{i.reason ? ` — ${i.reason}` : ''}</li>)}</ul>
                </details>
              )}
              {needCopy && (
                <div className="byk-warning">
                  <p>Avant de {mode === 'restore' ? 'restaurer' : 'remplacer des objets'}, garde une copie indépendante de tes données actuelles.</p>
                  <div className="byk-toolbar"><button className="byk-btn" onClick={() => void exportFull()}>Exporter mes données actuelles</button>
                    <label className="byk-radio"><input type="checkbox" checked={backedUp} onChange={(e) => setBackedUp(e.target.checked)} /> J'ai déjà une copie récente</label></div>
                </div>
              )}
              <button className="byk-btn byk-btn--primary" disabled={!canApply} onClick={() => void apply()}>{plan.counts.create + plan.counts.update === 0 ? 'Rien à importer' : mode === 'restore' ? 'Restaurer' : 'Importer'}</button>
            </>
          )}
        </section>
      )}
      {msg && <p role="status" className="byk-card">{msg}</p>}
    </div>
  );
}
