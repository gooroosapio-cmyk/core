import { NoteImport } from '../ui/NoteImport';
import { PrereqPanel } from '../ui/PrereqPanel';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { useNatural, useToday } from '../core/hooks';
import { ORGANS } from '../core/labels';
import type { Data, LocalObject } from '../core/types';
import { CONCEPT_STATUS_LABEL, usedValues, activateReviews, mergeConcepts, probableDuplicates, validationBlockers, setRevisionRule } from '../core/cortex';
import { useCortex, type ConceptView } from '../core/useCortex';
import { fmtDay } from '../domain/dates';
import { LEVELS, RESULT_LABEL, type Schedule } from '../domain/revision';
import { FieldsForm, type FieldSpec } from '../ui/FieldsForm';
import { History, LinksPanel } from '../ui/LinksPanel';
import { Icon } from '../ui/Icon';
import { FavoriteButton } from '../ui/FavoriteButton';

const TABS = [
  { id: 'bibliotheque', label: 'Bibliothèque' },
  { id: 'revisions', label: 'Révisions' },
  { id: 'sources', label: 'Sources' },
  { id: 'competences', label: 'Compétences' },
  { id: 'import', label: 'Import de notes' },
] as const;
const LEVEL_OPTS = LEVELS.map((l, i) => ({ id: String(i), label: l }));
const SOURCE_KINDS = [
  { id: 'book', label: 'Livre' }, { id: 'article', label: 'Article' }, { id: 'video', label: 'Vidéo' }, { id: 'course', label: 'Cours / formation' },
  { id: 'ai', label: 'IA (à contrôler)' }, { id: 'note', label: 'Note personnelle' }, { id: 'other', label: 'Autre' },
];
const MS_STATE: Record<string, string> = { done: 'réussi', caught_up: 'rattrapé (regroupé)', due: 'dû', overdue: 'en retard', upcoming: 'à venir', failed_open: 'non acquis' };

const conceptFields = (sources: LocalObject[], domains: string[] = []): FieldSpec[] => [
  { k: 'title', label: 'Titre', required: true },
  { k: 'definition', label: 'Définition personnelle', type: 'textarea', hint: 'Avec tes mots : c’est la reformulation qui compte.' },
  { k: 'domain', label: 'Domaine', suggestions: domains, hint: 'Texte libre ; les domaines déjà utilisés sont proposés.' },
  { k: 'sourceId', label: 'Source', type: 'select', options: sources.map((s) => ({ id: s.id, label: String(s.data.title) })) },
  { k: 'sourceUnverified', label: 'Source non vérifiée (à contrôler)', type: 'checkbox' },
  { k: 'explanation', label: 'Explication', type: 'textarea', advanced: true },
  { k: 'example', label: 'Exemple', type: 'textarea', advanced: true },
  { k: 'counterExample', label: 'Contre-exemple', type: 'textarea', advanced: true },
  { k: 'limits', label: 'Limites', type: 'textarea', advanced: true },
  { k: 'application', label: 'Application personnelle', type: 'textarea', advanced: true },
  { k: 'tags', label: 'Tags (séparés par des virgules)', advanced: true },
];
const SOURCE_FIELDS: FieldSpec[] = [
  { k: 'title', label: 'Titre', required: true },
  { k: 'kind', label: 'Type', type: 'select', options: SOURCE_KINDS },
  { k: 'author', label: 'Auteur' },
  { k: 'url', label: 'Lien ou référence', type: 'text' },
  { k: 'date', label: 'Date', type: 'date', advanced: true },
  { k: 'note', label: 'Extrait ou note', type: 'textarea', advanced: true },
  { k: 'readingStatus', label: 'Statut de lecture', type: 'select', options: [{ id: 'todo', label: 'À lire' }, { id: 'reading', label: 'En cours' }, { id: 'done', label: 'Lu' }], advanced: true },
];
const SKILL_FIELDS: FieldSpec[] = [
  { k: 'title', label: 'Compétence', required: true },
  { k: 'expectedResult', label: 'Résultat attendu', type: 'textarea' },
  { k: 'criteria', label: 'Critères vérifiables', type: 'textarea' },
  { k: 'declaredLevel', label: 'Niveau déclaré (autoévaluation facultative)', type: 'select', options: LEVEL_OPTS, advanced: true },
];

const nextReview = (s: Schedule | null) => {
  if (!s) return null;
  if (s.consolidationDue) return s.consolidationDue;
  return s.milestones.find((m) => m.state === 'due' || m.state === 'overdue' || m.state === 'upcoming')?.date ?? null;
};

/** CORTEX (S11–S18) — bibliothèque, fiches, révisions, sources, compétences. */
export function CortexPage() {
  const today = useToday();
  const data = useCortex(today);
  const [p, setP] = useSearchParams();
  const tab = p.get('onglet') ?? 'bibliotheque';
  const go = (q: Record<string, string>) => setP(tab === 'bibliotheque' ? q : { onglet: tab, ...q });
  if (!data) return <p className="byk-muted">Chargement…</p>;
  return (
    <div className="byk-stack">
      <header>
        <h1 className="byk-heading">{ORGANS.atlas.name}</h1>
        <p className="byk-muted">{ORGANS.atlas.tagline} · aucune fiche n'est marquée acquise à sa création.</p>
        <p className="byk-small"><Link to="/collections">Collections</Link> · <Link to="/graphe">Graphe</Link></p>
        <div className="byk-tabs" role="tablist" aria-label="Sections">
          {TABS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className="byk-btn" onClick={() => setP(t.id === 'bibliotheque' ? {} : { onglet: t.id })}>
            {t.label}{t.id === 'revisions' && data.queue.length > 0 ? ` (${data.queue.length})` : ''}</button>)}
        </div>
      </header>
      {tab === 'bibliotheque' && <Library data={data} today={today} p={p} go={go} />}
      {tab === 'revisions' && <Queue data={data} today={today} />}
      {tab === 'sources' && <Sources data={data} p={p} go={go} />}
      {tab === 'competences' && <Skills data={data} p={p} go={go} />}
      {tab === 'import' && <NoteImport concepts={data.views.map((v) => v.c)} />}
    </div>
  );
}

type CData = NonNullable<ReturnType<typeof useCortex>>;
type Go = (q: Record<string, string>) => void;

function Library({ data, today, p, go }: { data: CData; today: string; p: URLSearchParams; go: Go }) {
  const { repo } = useApp();
  const [domain, setDomain] = useState('');
  const [status, setStatus] = useState('');
  const [level, setLevel] = useState('');
  const [prov, setProv] = useState('');
  const [fav, setFav] = useState(false);
  const selId = p.get('c');
  const creating = p.get('nouveau') === 'concept';
  const list = data.views.filter((v) => v.c.data.status !== 'merged' || status === 'merged')
    .filter((v) => !domain || v.c.data.domain === domain)
    .filter((v) => !status ? v.c.data.status !== 'archived' : v.c.data.status === status)
    .filter((v) => !fav || v.c.data.favorite === true)
    .filter((v) => !level || v.demonstrated === Number(level))
    .filter((v) => !prov || (prov === 'unverified' ? v.c.data.sourceUnverified === true : prov === 'nosource' ? !v.c.data.sourceId && v.c.data.sourceUnverified !== true : Boolean(v.c.data.sourceId)))
    .sort((a, b) => String(a.c.data.title).localeCompare(String(b.c.data.title), 'fr'));
  const sel = data.views.find((v) => v.c.id === selId) ?? null;
  const filtered = Boolean(domain || status || level || prov || fav);
  return (
    <>
      <div className="byk-toolbar">
        <button className="byk-btn byk-btn--primary" onClick={() => go({ nouveau: 'concept' })}><Icon name="plus" /> Nouveau concept</button>
      </div>
      <div className="byk-row">
        <label className="byk-field byk-field--inline"><span>Domaine</span><select className="byk-input" value={domain} onChange={(e) => setDomain(e.target.value)}><option value="">Tous</option>{usedValues(data.views.map((v) => v.c), 'domain').map((d) => <option key={d}>{d}</option>)}</select></label>
        <label className="byk-field byk-field--inline"><span>État</span><select className="byk-input" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Actifs et capturés</option>{Object.entries(CONCEPT_STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="byk-field byk-field--inline"><span>Niveau démontré</span><select className="byk-input" value={level} onChange={(e) => setLevel(e.target.value)}><option value="">Tous</option>{LEVEL_OPTS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
        <label className="byk-field byk-field--inline"><span>Provenance</span><select className="byk-input" value={prov} onChange={(e) => setProv(e.target.value)}><option value="">Toutes</option><option value="source">Avec source</option><option value="unverified">Non vérifiée</option><option value="nosource">Sans source</option></select></label>
        <label className="byk-radio"><input type="checkbox" checked={fav} onChange={(e) => setFav(e.target.checked)} /> Favoris seulement</label>
      </div>
      <div className={`byk-split ${sel || creating ? 'has-detail' : ''}`}>
        <section className="byk-listpane" aria-label="Concepts">
          {list.length === 0 ? (
            <div className="byk-card"><p>{filtered ? 'Aucun concept ne correspond aux filtres.' : 'Bibliothèque vide. Crée un concept : seul le titre est obligatoire.'}</p>
              {filtered && <button className="byk-btn" onClick={() => { setDomain(''); setStatus(''); setLevel(''); setProv(''); setFav(false); }}>Retirer les filtres</button>}</div>
          ) : (
            <ul className="byk-cards">{list.map((v) => {
              const nr = nextReview(v.sched);
              return (
                <li key={v.c.id}><button className={`byk-card byk-item ${v.c.id === selId ? 'is-selected' : ''}`} onClick={() => go({ c: v.c.id })}>
                  <strong>{v.c.data.favorite === true && <span aria-label="favori">★ </span>}{String(v.c.data.title)}</strong>
                  <span className="byk-muted byk-small">{[v.c.data.domain, CONCEPT_STATUS_LABEL[String(v.c.data.status)], `démontré ${LEVELS[v.demonstrated].split(' ')[0]}`, v.sched?.due ? 'révision due' : nr ? `prochaine ${fmtDay(nr)}` : null].filter(Boolean).join(' · ')}</span>
                </button></li>
              );
            })}</ul>
          )}
        </section>
        {creating ? (
          <aside className="byk-card byk-detail" aria-label="Nouveau concept">
            <div className="byk-toolbar byk-toolbar--between"><h2 className="byk-heading byk-heading--sm">Nouveau concept</h2><button className="byk-btn" onClick={() => go({})} aria-label="Fermer"><Icon name="close" /></button></div>
            <NewConcept data={data} onDone={(id) => go(id ? { c: id } : {})} />
          </aside>
        ) : sel ? <ConceptPanel key={sel.c.id} v={sel} data={data} today={today} onClose={() => go({})} repoReady={Boolean(repo)} /> : null}
      </div>
    </>
  );
}

function NewConcept({ data, onDone }: { data: CData; onDone: (id: string | null) => void }) {
  const { repo } = useApp();
  const [title, setTitle] = useState('');
  const dups = probableDuplicates(title, data.views.map((v) => v.c));
  return (
    <>
      <label className="byk-field"><span>Titre (obligatoire)</span><input className="byk-input" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus /></label>
      {dups.length > 0 && <p className="byk-warning">Doublon probable : {dups.map((d) => <Link key={d.id} to={`/cortex?c=${d.id}`}>{String(d.data.title)}</Link>)}. Tu pourras fusionner depuis la fiche ; rien n'est fusionné automatiquement.</p>}
      <FieldsForm key={title ? 'x' : 'y'} fields={conceptFields(data.sources, usedValues(data.views.map((v) => v.c), 'domain')).filter((f) => f.k !== 'title')} submitLabel="Enregistrer le concept" onCancel={() => onDone(null)}
        onSubmit={async (d) => {
          if (!title.trim()) throw new Error('Le titre est obligatoire');
          const tags = typeof d.tags === 'string' ? d.tags.split(',').map((t) => t.trim()).filter(Boolean) : [];
          onDone(await repo.create('knowledge', { ...d, title: title.trim(), tags, aliases: [], status: 'captured', origin: 'manual', declaredLevel: null, history: [] }));
        }} />
    </>
  );
}

function ConceptPanel({ v, data, today, onClose }: { v: ConceptView; data: CData; today: string; onClose: () => void; repoReady: boolean }) {
  const { repo } = useApp();
  const [editing, setEditing] = useState(false);
  const [qForm, setQForm] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [mergeId, setMergeId] = useState('');
  const [app, setApp] = useState<null | { kind: 'application' | 'transmission'; situation: string; approach: string; result: string; proof: string }>(null);
  const c = v.c; const d = c.data;
  if (editing) return (
    <aside className="byk-card byk-detail" aria-label="Modifier le concept">
      <h2 className="byk-heading byk-heading--sm">Modifier</h2>
      <FieldsForm fields={conceptFields(data.sources, usedValues(data.views.map((v) => v.c), 'domain'))} initial={{ ...d, tags: Array.isArray(d.tags) ? (d.tags as string[]).join(', ') : d.tags ?? null }} submitLabel="Enregistrer" onCancel={() => setEditing(false)}
        onSubmit={async (x) => {
          const tags = typeof x.tags === 'string' ? x.tags.split(',').map((t) => t.trim()).filter(Boolean) : [];
          const major = d.j0 && String(x.definition ?? '') !== String(d.definition ?? '');
          await repo.updateWithHistory(c.id, { ...x, tags, ...(major ? { versions: [...((d.versions as Data[]) ?? []), { at: new Date().toISOString(), definition: d.definition ?? null }] } : {}) }, major ? 'Définition modifiée (version conservée)' : 'Modifié');
          setEditing(false);
          if (major) setMsg('Définition modifiée : l’ancienne version est conservée. Tu peux réactiver un cycle de révision depuis « Plus d’options » si tu le juges utile.');
        }} />
    </aside>
  );
  const blockers = validationBlockers(d, v.questions);
  const source = data.sources.find((s) => s.id === d.sourceId);
  const dups = probableDuplicates(String(d.title), data.views.map((x) => x.c), c.id);
  const others = data.views.filter((x) => x.c.id !== c.id && x.c.data.status !== 'merged');
  const declared = d.declaredLevel != null && d.declaredLevel !== '' ? Number(d.declaredLevel) : null;
  return (
    <aside className="byk-card byk-detail" aria-label="Fiche concept">
      <div className="byk-toolbar byk-toolbar--between">
        <span className="byk-badge">{CONCEPT_STATUS_LABEL[String(d.status)]}{d.domain ? ` · ${String(d.domain)}` : ''}</span>
        <button className="byk-btn" onClick={onClose} aria-label="Fermer le détail"><Icon name="close" /></button>
      </div>
      <h2 className="byk-title">{String(d.title)}</h2>
      {d.status !== 'merged' && <FavoriteButton o={c} label="ce concept" />}
      {Array.isArray(d.aliases) && (d.aliases as string[]).length > 0 && <p className="byk-muted byk-small">Alias : {(d.aliases as string[]).join(', ')}</p>}
      {d.status === 'merged' && <p className="byk-warning">Fusionné dans <Link to={`/cortex?c=${String(d.mergedInto)}`}>un autre concept</Link>. Plus aucune révision n'est prévue ici ; l'historique reste consultable.</p>}
      {dups.length > 0 && d.status !== 'merged' && <p className="byk-warning">Doublon probable : {dups.map((x) => <Link key={x.id} to={`/cortex?c=${x.id}`}>{String(x.data.title)}</Link>)}.</p>}
      <dl className="byk-dl">
        <dt>Définition</dt><dd>{d.definition ? String(d.definition) : <span className="byk-muted">À reformuler avec tes mots</span>}</dd>
        {d.example ? (<><dt>Exemple</dt><dd>{String(d.example)}</dd></>) : null}
        {d.counterExample ? (<><dt>Contre-exemple</dt><dd>{String(d.counterExample)}</dd></>) : null}
        {d.limits ? (<><dt>Limites</dt><dd>{String(d.limits)}</dd></>) : null}
        <dt>Source</dt><dd>{source ? <Link to={`/cortex?onglet=sources&s=${source.id}`}>{String(source.data.title)}</Link> : d.sourceUnverified ? <span className="byk-warning-inline">Non vérifiée</span> : <span className="byk-muted">Aucune</span>}{source?.data.kind === 'ai' ? ' · provenance IA à contrôler' : ''}</dd>
        <dt>Niveau démontré</dt><dd>{LEVELS[v.demonstrated]} <span className="byk-muted byk-small">(calculé à partir des preuves)</span></dd>
        <dt>Niveau déclaré</dt><dd>{declared != null ? LEVELS[declared] : <span className="byk-muted">Non déclaré</span>}{declared != null && declared !== v.demonstrated ? <span className="byk-muted byk-small"> · diffère du démontré</span> : null}</dd>
        {d.importedText ? (<><dt>Extrait importé</dt><dd className="byk-small byk-prewrap">{String(d.importedText)}</dd></>) : null}
        {d.original ? (<><dt>Texte original</dt><dd className="byk-small">{String(d.original)}</dd></>) : null}
      </dl>

      <h3 className="byk-sub">Questions de rappel ({v.questions.filter((q) => !q.data.trashedAt).length})</h3>
      <ul className="byk-list">{v.questions.map((q) => <li key={q.id}>{String(q.data.prompt)}</li>)}</ul>
      {qForm ? (
        <FieldsForm fields={[{ k: 'prompt', label: 'Question', required: true, type: 'textarea' }, { k: 'answer', label: 'Correction', required: true, type: 'textarea' }, { k: 'criteria', label: 'Critères de réussite', type: 'textarea' }, { k: 'hint', label: 'Indice (aide)', advanced: true }]}
          submitLabel="Enregistrer la question" onCancel={() => setQForm(false)}
          onSubmit={async (x) => { await repo.create('question', { ...x, conceptId: c.id, kind: 'free', version: 1, status: 'active' }); setQForm(false); }} />
      ) : <button className="byk-btn byk-btn--primary" onClick={() => setQForm(true)}><Icon name="plus" /> Créer une question</button>}

      <h3 className="byk-sub">Révisions</h3>
      {!d.j0 ? (
        d.status === 'captured' ? (
          <div>
            {blockers.length > 0 ? <p className="byk-muted byk-small">Pour activer les révisions, il manque : {blockers.join(' · ')}.</p> : <p className="byk-small">J0 sera aujourd'hui ({fmtDay(today)}) : révisions à J+1, J+3, J+7, J+14 et J+30.</p>}
            <button className="byk-btn byk-btn--primary" disabled={blockers.length > 0} onClick={() => void activateReviews(repo, c, today).then(() => setMsg('Révisions activées'))}>Activer les révisions</button>
          </div>
        ) : <p className="byk-muted">Aucune échéance.</p>
      ) : (
        <>
          <p className="byk-small">J0 : {fmtDay(String(d.j0))}{v.sched?.consolidationDue ? ` · consolidation ${v.sched.consolidationDue <= today ? 'due' : 'prévue'} le ${fmtDay(v.sched.consolidationDue)}` : ''}</p>
          <ol className="byk-milestones">{v.sched?.milestones.map((m) => <li key={m.offset} className={`is-${m.state}`}><span>J+{m.offset}</span> <span>{fmtDay(m.date)}</span> <span className="byk-muted byk-small">{MS_STATE[m.state]}{m.lateDays > 0 ? ` · ${m.lateDays} j de retard` : ''}{m.adjusted ? ` · ajusté (prévu le ${fmtDay(m.adjusted.nominal)} : ${m.adjusted.reason})` : ''}</span></li>)}</ol>
          {v.sched?.due && <Link className="byk-btn byk-btn--primary" to={`/cortex/rappel?c=${c.id}`}>Commencer le rappel</Link>}
          {d.status === 'archived' && <p className="byk-muted byk-small">Concept archivé : aucune nouvelle relance.</p>}
        </>
      )}
      {msg && <p className="byk-muted byk-small" role="status">{msg}</p>}

      <h3 className="byk-sub">Applications et preuves</h3>
      <ul className="byk-list">{data.proofs.filter((x) => Array.isArray(x.data.targetIds) && (x.data.targetIds as string[]).includes(c.id)).map((x) => (
        <li key={x.id}>{x.data.kind === 'transmission' ? 'Explication/transmission' : 'Application'} · {String(x.data.description)} · <span className="byk-muted">{x.data.status === 'rejected' ? 'rejetée' : 'déclarée'}</span>{' '}
          <button className="byk-btn byk-btn--ghost byk-btn--sm" onClick={() => void repo.update(x.id, { status: x.data.status === 'rejected' ? 'declared' : 'rejected' })}>{x.data.status === 'rejected' ? 'Rétablir' : 'Invalider'}</button></li>))}</ul>
      {app ? <ApplicationForm value={app} onChange={setApp} onCancel={() => setApp(null)} onSave={async () => {
        await repo.create('proof', { kind: app.kind, description: app.proof.trim() || app.result.trim() || app.situation.trim(), situation: app.situation || null, approach: app.approach || null, result: app.result || null, status: 'declared', targetIds: [c.id], date: today });
        setApp(null);
      }} /> : (
        <div className="byk-toolbar">
          <button className="byk-btn" onClick={() => setApp({ kind: 'application', situation: '', approach: '', result: '', proof: '' })}>Ajouter une application</button>
          <button className="byk-btn" onClick={() => setApp({ kind: 'transmission', situation: '', approach: '', result: '', proof: '' })}>Enregistrer une explication critique</button>
        </div>
      )}

      <PrereqPanel target={c} />
      <LinksPanel obj={c} defaultKind="EXPLIQUE" />
      <details className="byk-more"><summary>Plus d'options</summary>
        <div className="byk-toolbar">
          <button className="byk-btn" onClick={() => setEditing(true)}>Modifier</button>
          {d.status !== 'archived' && d.status !== 'merged' && <button className="byk-btn" onClick={() => void repo.updateWithHistory(c.id, { status: 'archived', previousStatus: d.status }, 'Archivé')}>Archiver</button>}
          {d.status === 'archived' && d.j0 ? <>
            <button className="byk-btn" onClick={() => void repo.updateWithHistory(c.id, { status: 'active' }, 'Réactivé : reprise du cycle')}>Réactiver (reprendre le cycle)</button>
            <button className="byk-btn" onClick={() => void activateReviews(repo, c, today)}>Réactiver (nouveau J0 aujourd'hui)</button>
          </> : null}
          {d.status === 'archived' && !d.j0 ? <button className="byk-btn" onClick={() => void repo.updateWithHistory(c.id, { status: 'captured' }, 'Désarchivé')}>Désarchiver</button> : null}
          {d.status === 'active' && <button className="byk-btn" onClick={() => { if (window.confirm('Relancer un cycle complet (nouveau J0 aujourd’hui) ? L’historique des révisions est conservé.')) void activateReviews(repo, c, today); }}>Relancer un cycle</button>}
          <label className="byk-field byk-field--inline"><span>Niveau déclaré</span>
            <select className="byk-input" value={declared ?? ''} onChange={(e) => void repo.updateWithHistory(c.id, { declaredLevel: e.target.value === '' ? null : Number(e.target.value) }, 'Niveau déclaré modifié')}>
              <option value="">Non déclaré</option>{LEVEL_OPTS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></label>
        </div>
        {d.status !== 'merged' && others.length > 0 && (
          <form className="byk-row" onSubmit={(e) => { e.preventDefault(); const o = others.find((x) => x.c.id === mergeId); if (!o) return;
            if (window.confirm(`Fusionner « ${String(o.c.data.title)} » dans « ${String(d.title)} » ? Alias, sources, questions et liens seront conservés ici ; l'autre fiche restera consultable comme « fusionnée ».`)) void mergeConcepts(repo, c, o.c).then(() => { setMergeId(''); setMsg('Fusion effectuée'); }); }}>
            <label className="byk-field byk-field--inline"><span>Fusionner un synonyme dans ce concept</span>
              <select className="byk-input" value={mergeId} onChange={(e) => setMergeId(e.target.value)}><option value="">Choisir…</option>{others.map((o) => <option key={o.c.id} value={o.c.id}>{String(o.c.data.title)}</option>)}</select></label>
            <button className="byk-btn" type="submit" disabled={!mergeId}>Fusionner</button>
          </form>
        )}
      </details>
      <details className="byk-more"><summary>Historique des rappels ({v.logs.length}) et modifications</summary>
        <ul className="byk-list">{v.logs.slice().reverse().map((l) => <li key={l.id}>{fmtDay(l.date)} · {l.offset != null ? `J+${l.offset}` : 'consolidation'}{l.caughtUp.length ? ` (rattrape J+${l.caughtUp.join(', J+')})` : ''} · {RESULT_LABEL[l.result]}{l.helpUsed ? ' · avec aide' : ''}</li>)}</ul>
        <History data={d} />
      </details>
    </aside>
  );
}

type AppDraft = { kind: 'application' | 'transmission'; situation: string; approach: string; result: string; proof: string };
function ApplicationForm({ value, onChange, onSave, onCancel }: { value: AppDraft; onChange: (v: AppDraft) => void; onSave: () => Promise<void>; onCancel: () => void }) {
  const set = (k: keyof AppDraft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...value, [k]: e.target.value });
  return (
    <form className="byk-card" onSubmit={(e) => { e.preventDefault(); if (!value.situation.trim() && !value.result.trim()) return; void onSave(); }}>
      <h4 className="byk-sub">{value.kind === 'application' ? 'Application concrète' : 'Explication critique / transmission'}</h4>
      <label className="byk-field"><span>Situation</span><textarea className="byk-input" rows={2} value={value.situation} onChange={set('situation')} /></label>
      {value.kind === 'application' && <label className="byk-field"><span>Démarche</span><textarea className="byk-input" rows={2} value={value.approach} onChange={set('approach')} /></label>}
      <label className="byk-field"><span>Résultat</span><textarea className="byk-input" rows={2} value={value.result} onChange={set('result')} /></label>
      <label className="byk-field"><span>Preuve (lien, référence, description)</span><input className="byk-input" value={value.proof} onChange={set('proof')} /></label>
      <div className="byk-toolbar"><button className="byk-btn byk-btn--primary" type="submit">Enregistrer</button><button className="byk-btn" type="button" onClick={onCancel}>Annuler</button></div>
    </form>
  );
}

/** S14 — file : consolidations, retards (regroupés), dus du jour ; plafond réglable, sans simuler de validation. */
function RevisionRule({ today }: { today: string }) {
  const { repo } = useApp();
  const rec = useNatural('setting', 'revision');
  const on = rec?.data.adaptive === true;
  const [f, setF] = useState({ longer: '', shorter: '' });
  const [msg, setMsg] = useState<string | null>(null);
  if (rec === undefined) return null;
  const longer = f.longer || String(rec?.data.longer ?? '1.5').replace('.', ',');
  const shorter = f.shorter || String(rec?.data.shorter ?? '0.6').replace('.', ',');
  const versions = (rec?.data.versions as Record<string, unknown>[] | undefined) ?? [];
  const save = (adaptive: boolean) => {
    setMsg(null);
    void setRevisionRule(repo, { adaptive, longer: Number(longer.replace(',', '.')), shorter: Number(shorter.replace(',', '.')), today })
      .then(() => { setF({ longer: '', shorter: '' }); setMsg(adaptive ? 'Règle adaptative enregistrée (nouvelle version, effective dès aujourd’hui).' : 'Règle fixe rétablie (nouvelle version).'); }, (x: Error) => setMsg(x.message));
  };
  return (
    <details className="byk-more"><summary>Règle de révision : {on ? `adaptative (v${String(rec?.data.version)}, depuis le ${fmtDay(String(rec?.data.since))})` : 'fixe J+1, 3, 7, 14, 30'}</summary>
      <p className="byk-small">Option P1, désactivée par défaut. Activée, elle déplace seulement le <strong>prochain</strong> jalon à venir d'un concept selon tes derniers rappels faits depuis l'activation : deux rappels sans aide réussis d'affilée allongent l'écart, un rappel hésitant, partiel, incorrect ou avec aide le raccourcit. Les jalons validés, les tentatives passées et les consolidations ne changent jamais. Chaque changement de règle crée une version datée.</p>
      <div className="byk-row">
        <label className="byk-field byk-field--inline"><span>Allongement (× 1 à 3)</span><input className="byk-input byk-input--num" inputMode="decimal" value={longer} onChange={(e) => setF({ ...f, longer: e.target.value })} /></label>
        <label className="byk-field byk-field--inline"><span>Raccourcissement (× 0,2 à 1)</span><input className="byk-input byk-input--num" inputMode="decimal" value={shorter} onChange={(e) => setF({ ...f, shorter: e.target.value })} /></label>
      </div>
      <div className="byk-toolbar">
        <button className="byk-btn" onClick={() => save(true)}>{on ? 'Enregistrer une nouvelle version' : 'Activer la règle adaptative'}</button>
        {on && <button className="byk-btn" onClick={() => save(false)}>Revenir à la règle fixe</button>}
      </div>
      {msg && <p className="byk-small" role="status">{msg}</p>}
      {versions.length > 0 && <ul className="byk-list">{versions.map((x, i) => <li key={i} className="byk-small">v{String(x.version ?? '?')} · {x.adaptive ? `adaptative × ${String(x.longer).replace('.', ',')} / × ${String(x.shorter).replace('.', ',')}` : 'fixe'}{x.since ? ` · du ${fmtDay(String(x.since))}` : ''} au {fmtDay(String(x.until))}</li>)}</ul>}
    </details>
  );
}

function Queue({ data, today }: { data: CData; today: string }) {
  const { repo } = useApp();
  const settings = useNatural('setting', 'cortex');
  const [domain, setDomain] = useState('');
  const cap = typeof settings?.data.dailyCap === 'number' ? (settings.data.dailyCap as number) : 10;
  const doneToday = new Set(data.views.flatMap((v) => v.logs.filter((l) => l.date === today).map((l) => l.conceptId))).size;
  const q = data.queue.filter((v) => !domain || v.c.data.domain === domain);
  const room = Math.max(0, cap - doneToday);
  const shown = q.slice(0, room);
  const deferred = q.length - shown.length;
  const groups: [string, ConceptView[]][] = [
    ['Consolidation', shown.filter((v) => v.sched!.consolidationDue && v.sched!.consolidationDue <= today)],
    ['En retard', shown.filter((v) => !(v.sched!.consolidationDue && v.sched!.consolidationDue <= today) && v.sched!.current && v.sched!.current.lateDays > 0)],
    ["Dues aujourd'hui", shown.filter((v) => !(v.sched!.consolidationDue && v.sched!.consolidationDue <= today) && v.sched!.current?.lateDays === 0)],
  ];
  const upcoming = data.views.filter((v) => v.c.data.status === 'active' && !v.sched?.due).map((v) => nextReview(v.sched)).filter((d): d is string => !!d && d <= fmtPlus(today, 7)).length;
  return (
    <>
      <section className="byk-card">
        <div className="byk-row">
          <label className="byk-field byk-field--inline"><span>Domaine</span><select className="byk-input" value={domain} onChange={(e) => setDomain(e.target.value)}><option value="">Tous</option>{usedValues(data.views.map((v) => v.c), 'domain').map((d) => <option key={d}>{d}</option>)}</select></label>
          <label className="byk-field byk-field--inline"><span>Plafond quotidien (concepts)</span>
            <input className="byk-input" type="number" min={1} max={50} value={cap} onChange={(e) => { const n = Number(e.target.value); if (n >= 1) void repo.upsertNatural('setting', 'cortex', { dailyCap: n }); }} /></label>
        </div>
        <p className="byk-small">{doneToday} concept(s) révisé(s) aujourd'hui · durée proposée : environ {Math.min(20, Math.max(5, shown.length * 2))} min · {upcoming} révision(s) dans les 7 prochains jours.</p>
        {deferred > 0 && <p className="byk-warning">{deferred} révision(s) au-delà du plafond restent dues (non validées). Pense à limiter les nouvelles acquisitions.</p>}
        <RevisionRule today={today} />
      </section>
      {shown.length === 0 ? <div className="byk-card"><p>{q.length === 0 ? 'Aucune révision due. ' : 'Plafond du jour atteint. '}Les révisions apparaissent ici à J+1, J+3, J+7, J+14 et J+30 après l'activation d'un concept.</p></div> : (
        <>
          <Link className="byk-btn byk-btn--primary" to="/cortex/rappel">Commencer le rappel ({shown.length})</Link>
          {groups.filter(([, l]) => l.length).map(([label, l]) => (
            <section key={label} className="byk-card"><h2 className="byk-sub">{label} ({l.length})</h2>
              <ul className="byk-list">{l.map((v) => <li key={v.c.id}><Link to={`/cortex/rappel?c=${v.c.id}`}>{String(v.c.data.title)}</Link> <span className="byk-muted byk-small">
                {v.sched!.current ? `J+${v.sched!.current.offset}${v.sched!.current.lateDays ? ` · ${v.sched!.current.lateDays} j de retard` : ''}` : 'consolidation'}{v.sched!.toCatchUp.length ? ` · regroupe J+${v.sched!.toCatchUp.join(', J+')}` : ''}</span></li>)}</ul></section>
          ))}
        </>
      )}
    </>
  );
}
const fmtPlus = (d: string, n: number) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

function Sources({ data, p, go }: { data: CData; p: URLSearchParams; go: Go }) {
  const { repo } = useApp();
  const selId = p.get('s');
  const creating = p.get('nouveau') === 'source';
  const [editing, setEditing] = useState(false);
  const sel = data.sources.find((s) => s.id === selId) ?? null;
  const kindLabel = (k: unknown) => SOURCE_KINDS.find((x) => x.id === k)?.label ?? 'Type non précisé';
  return (
    <>
      <div className="byk-toolbar"><button className="byk-btn byk-btn--primary" onClick={() => go({ nouveau: 'source' })}><Icon name="plus" /> Nouvelle source</button></div>
      <p className="byk-muted byk-small">Une source n'est pas une vérité : une réponse d'IA est une provenance à contrôler.</p>
      <div className={`byk-split ${sel || creating ? 'has-detail' : ''}`}>
        <section className="byk-listpane">
          {data.sources.length === 0 ? <div className="byk-card"><p>Aucune source. Livres, articles, cours, vidéos : enregistre-les par lien ou référence.</p></div> : (
            <ul className="byk-cards">{data.sources.map((s) => <li key={s.id}><button className={`byk-card byk-item ${s.id === selId ? 'is-selected' : ''}`} onClick={() => go({ s: s.id })}>
              <strong>{s.data.favorite === true && <span aria-label="favori">★ </span>}{String(s.data.title)}</strong><span className="byk-muted byk-small">{kindLabel(s.data.kind)}{s.data.author ? ` · ${String(s.data.author)}` : ''}</span></button></li>)}</ul>
          )}
        </section>
        {creating ? (
          <aside className="byk-card byk-detail" aria-label="Nouvelle source"><h2 className="byk-heading byk-heading--sm">Nouvelle source</h2>
            <FieldsForm fields={SOURCE_FIELDS} submitLabel="Enregistrer" onCancel={() => go({})} onSubmit={async (d) => { const id = await repo.create('source', { ...d, history: [] }); go({ s: id }); }} /></aside>
        ) : sel ? (
          <aside className="byk-card byk-detail" aria-label="Source">
            <div className="byk-toolbar byk-toolbar--between"><span className="byk-badge">{kindLabel(sel.data.kind)}</span><button className="byk-btn" onClick={() => go({})} aria-label="Fermer"><Icon name="close" /></button></div>
            {editing ? <FieldsForm fields={SOURCE_FIELDS} initial={sel.data} submitLabel="Enregistrer" onCancel={() => setEditing(false)} onSubmit={async (d) => { await repo.updateWithHistory(sel.id, d, 'Modifiée'); setEditing(false); }} /> : (
              <>
                <h2 className="byk-title">{String(sel.data.title)}</h2>
                <FavoriteButton o={sel} label="cette source" />
                <dl className="byk-dl">
                  <dt>Auteur</dt><dd>{sel.data.author ? String(sel.data.author) : 'Inconnu'}</dd>
                  <dt>Référence</dt><dd>{sel.data.url ? (/^https?:\/\//.test(String(sel.data.url)) ? <a href={String(sel.data.url)} target="_blank" rel="noopener noreferrer">{String(sel.data.url)}</a> : String(sel.data.url)) : '—'}</dd>
                  <dt>Lecture</dt><dd>{({ todo: 'À lire', reading: 'En cours', done: 'Lu' } as Record<string, string>)[String(sel.data.readingStatus)] ?? 'Inconnue'}</dd>
                  {sel.data.note ? (<><dt>Note</dt><dd>{String(sel.data.note)}</dd></>) : null}
                </dl>
                <h3 className="byk-sub">Concepts issus de cette source</h3>
                <ul className="byk-list">{data.views.filter((v) => v.c.data.sourceId === sel.id || ((v.c.data.extraSourceIds as string[]) ?? []).includes(sel.id)).map((v) => <li key={v.c.id}><Link to={`/cortex?c=${v.c.id}`}>{String(v.c.data.title)}</Link></li>)}</ul>
                <div className="byk-toolbar"><button className="byk-btn" onClick={() => setEditing(true)}>Modifier</button></div>
                <LinksPanel obj={sel} defaultKind="SOUTIENT" />
              </>
            )}
          </aside>
        ) : null}
      </div>
    </>
  );
}

function Skills({ data, p, go }: { data: CData; p: URLSearchParams; go: Go }) {
  const { repo } = useApp();
  const today = useToday();
  const selId = p.get('k');
  const creating = p.get('nouveau') === 'skill';
  const [app, setApp] = useState<AppDraft | null>(null);
  const [editing, setEditing] = useState(false);
  const sel = data.skills.find((s) => s.id === selId) ?? null;
  const appsOf = (id: string) => data.proofs.filter((x) => x.data.kind === 'application' && Array.isArray(x.data.targetIds) && (x.data.targetIds as string[]).includes(id));
  const demonstrated = (id: string) => appsOf(id).filter((x) => x.data.status !== 'rejected').length;
  return (
    <>
      <div className="byk-toolbar"><button className="byk-btn byk-btn--primary" onClick={() => go({ nouveau: 'skill' })}><Icon name="plus" /> Nouvelle compétence</button></div>
      <div className={`byk-split ${sel || creating ? 'has-detail' : ''}`}>
        <section className="byk-listpane">
          {data.skills.length === 0 ? <div className="byk-card"><p>Aucune compétence. Décris un résultat attendu et des critères vérifiables ; le niveau démontré viendra des preuves.</p></div> : (
            <ul className="byk-cards">{data.skills.map((s) => <li key={s.id}><button className={`byk-card byk-item ${s.id === selId ? 'is-selected' : ''}`} onClick={() => go({ k: s.id })}>
              <strong>{String(s.data.title)}</strong><span className="byk-muted byk-small">{demonstrated(s.id) ? `Appliquée · ${demonstrated(s.id)} preuve(s) valide(s)` : 'Non démontrée'}</span></button></li>)}</ul>
          )}
        </section>
        {creating ? (
          <aside className="byk-card byk-detail" aria-label="Nouvelle compétence"><h2 className="byk-heading byk-heading--sm">Nouvelle compétence</h2>
            <FieldsForm fields={SKILL_FIELDS} submitLabel="Enregistrer" onCancel={() => go({})} onSubmit={async (d) => { const id = await repo.create('skill', { ...d, declaredLevel: d.declaredLevel != null ? Number(d.declaredLevel) : null, history: [] }); go({ k: id }); }} /></aside>
        ) : sel ? (
          <aside className="byk-card byk-detail" aria-label="Compétence">
            <div className="byk-toolbar byk-toolbar--between"><span className="byk-badge">Compétence</span><button className="byk-btn" onClick={() => go({})} aria-label="Fermer"><Icon name="close" /></button></div>
            {editing ? <FieldsForm fields={SKILL_FIELDS} initial={sel.data} submitLabel="Enregistrer" onCancel={() => setEditing(false)} onSubmit={async (d) => { await repo.updateWithHistory(sel.id, { ...d, declaredLevel: d.declaredLevel != null ? Number(d.declaredLevel) : null }, 'Modifiée'); setEditing(false); }} /> : (
              <>
                <h2 className="byk-title">{String(sel.data.title)}</h2>
                <dl className="byk-dl">
                  <dt>Résultat attendu</dt><dd>{sel.data.expectedResult ? String(sel.data.expectedResult) : '—'}</dd>
                  <dt>Critères</dt><dd>{sel.data.criteria ? String(sel.data.criteria) : '—'}</dd>
                  <dt>Déclaré</dt><dd>{sel.data.declaredLevel != null ? LEVELS[Number(sel.data.declaredLevel)] : 'Non déclaré'}</dd>
                  <dt>Démontré</dt><dd>{demonstrated(sel.id) ? `Appliqué (${demonstrated(sel.id)} preuve(s) valide(s))` : 'Non démontré'}</dd>
                </dl>
                <h3 className="byk-sub">Applications</h3>
                <ul className="byk-list">{appsOf(sel.id).map((x) => <li key={x.id}>{String(x.data.situation ?? x.data.description)} · {String(x.data.result ?? '')} · <span className="byk-muted">{x.data.status === 'rejected' ? 'preuve invalidée' : 'déclarée'}</span>{' '}
                  <button className="byk-btn byk-btn--ghost byk-btn--sm" onClick={() => void repo.update(x.id, { status: x.data.status === 'rejected' ? 'declared' : 'rejected' })}>{x.data.status === 'rejected' ? 'Rétablir' : 'Invalider'}</button></li>)}</ul>
                {app ? <ApplicationForm value={app} onChange={setApp} onCancel={() => setApp(null)} onSave={async () => {
                  await repo.create('proof', { kind: 'application', description: app.proof.trim() || app.result.trim() || app.situation.trim(), situation: app.situation || null, approach: app.approach || null, result: app.result || null, status: 'declared', targetIds: [sel.id], date: today });
                  setApp(null);
                }} /> : <button className="byk-btn byk-btn--primary" onClick={() => setApp({ kind: 'application', situation: '', approach: '', result: '', proof: '' })}>Ajouter une application</button>}
                <p className="byk-muted byk-small">Une même preuve compte une seule fois, même reliée à plusieurs objets. Invalider une preuve recalcule le niveau démontré sans effacer les autres.</p>
                <div className="byk-toolbar"><button className="byk-btn" onClick={() => setEditing(true)}>Modifier</button></div>
                <PrereqPanel target={sel} />
                <LinksPanel obj={sel} defaultKind="EST_PREREQUIS_DE" />
                <details className="byk-more"><summary>Historique</summary><History data={sel.data} /></details>
              </>
            )}
          </aside>
        ) : null}
      </div>
    </>
  );
}
