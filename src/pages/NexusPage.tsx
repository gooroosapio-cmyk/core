import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../core/AppContext';
import { useNatural, useObjects, usePrismeCtx, useToday } from '../core/hooks';
import { FUNCTIONS } from '../core/labels';
import type { Data } from '../core/types';
import { download } from '../core/exporter';
import { CATEGORIES, CONTEXT_KINDS, OP_LABEL, applyProposal, blockedOf, exportsWith, assess, buildPackage, parseResponse, recordImport, type Category, type Op, type ParsedResponse, type Proposal, type Verdict } from '../core/nexus';
import { addDays, fmtDay } from '../domain/dates';
import { fmtDateTime } from '../ui/format';

/** NEXUS (S33–S34) — pont manuel avec CORE : export lisible + paquet JSON, import examiné proposition par proposition. */
export function NexusPage() {
  const [p, setP] = useSearchParams();
  const tab = p.get('onglet') ?? 'export';
  return (
    <div className="byk-stack">
      <header>
        <h1 className="byk-heading">{FUNCTIONS.coreLink.name}</h1>
        <p className="byk-muted">{FUNCTIONS.coreLink.tagline} · pont manuel : tu copies le contexte vers CORE et tu importes sa réponse. Aucune connexion IA intégrée, rien n'est appliqué sans ton choix.</p>
        <div className="byk-tabs" role="group" aria-label="Sections">
          <button className="byk-btn" aria-pressed={tab === 'export'} onClick={() => setP({})}>Export</button>
          <button className="byk-btn" aria-pressed={tab === 'import'} onClick={() => setP({ onglet: 'import' })}>Import</button>
          <button className="byk-btn" aria-pressed={tab === 'historique'} onClick={() => setP({ onglet: 'historique' })}>Historique</button>
        </div>
      </header>
      {tab === 'export' ? <Export /> : tab === 'import' ? <Import /> : <HistoryView />}
    </div>
  );
}

function Export() {
  const { repo } = useApp();
  const today = useToday();
  const ctx = usePrismeCtx(today);
  const goals = useObjects('goal'), projects = useObjects('project'), concepts = useObjects('knowledge'), thoughts = useObjects('thought'), decisions = useObjects('decision'), principles = useObjects('principle'), entries = useObjects('profile_entry'), questions = useObjects('question');
  const [conceptIds, setConceptIds] = useState<string[]>([]);
  const [kind, setKind] = useState('weekly');
  const [from, setFrom] = useState(addDays(today, -6));
  const [to, setTo] = useState(today);
  const [goalId, setGoalId] = useState('');
  const [question, setQuestion] = useState('');
  const [inc, setInc] = useState<Category[]>(CATEGORIES.filter((c) => c.default).map((c) => c.id));
  const [out, setOut] = useState<{ md: string; json: string; id: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const coreSetting = useNatural('setting', 'core');
  const exchanges = useObjects('core_exchange');
  const [blockMsg, setBlockMsg] = useState<string | null>(null);
  const blocked = blockedOf(coreSetting);
  if (!ctx || !goals || !projects || !concepts || !thoughts || !decisions || !principles || !entries) return <p className="byk-muted">Chargement…</p>;
  const x = { goals, projects, concepts, thoughts, decisions, principles, entries, questions: questions ?? [] };
  const preview = buildPackage({ kind, from, to, question, include: inc, goalId: goalId || null, blocked, conceptIds }, ctx, x);
  const toggleBlock = (c: Category, on: boolean) => {
    const next = on ? [...new Set([...blocked, c])] : blocked.filter((b) => b !== c);
    void repo.upsertNatural('setting', 'core', { blocked: next });
    if (on) {
      const old = exportsWith(exchanges ?? [], c).length;
      const label = CATEGORIES.find((k) => k.id === c)?.label ?? c;
      setBlockMsg(`« ${label} » ne sera plus incluse dans aucun nouveau contexte.${old ? ` Attention : ${old} contexte(s) déjà exporté(s) la contenaient. Ils restent là où tu les as collés ou téléchargés ; BYAKUGAN ne peut pas les retirer.` : ''}`);
    } else setBlockMsg(null);
  };
  const counts = Object.entries(preview.pkg.data as Record<string, unknown>).map(([k, v]) => `${k} : ${Array.isArray(v) ? v.length : 'résumé'}`);
  const setKindAndPeriod = (k: string) => { setKind(k); const d = CONTEXT_KINDS.find((c) => c.id === k)?.days ?? 30; setFrom(addDays(today, -(d - 1))); setTo(today); };
  return (
    <>
      <section className="byk-card">
        <div className="byk-row">
          <label className="byk-field byk-field--inline"><span>Type de contexte</span><select className="byk-input" value={kind} onChange={(e) => setKindAndPeriod(e.target.value)}>{CONTEXT_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></label>
          <label className="byk-field byk-field--inline"><span>Du</span><input className="byk-input" type="date" max={to} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="byk-field byk-field--inline"><span>Au</span><input className="byk-input" type="date" max={today} value={to} onChange={(e) => setTo(e.target.value)} /></label>
          {kind === 'goal' && <label className="byk-field byk-field--inline"><span>Objectif</span><select className="byk-input" value={goalId} onChange={(e) => setGoalId(e.target.value)}><option value="">Tous</option>{goals.map((g) => <option key={g.id} value={g.id}>{String(g.data.title)}</option>)}</select></label>}
        </div>
        {kind === 'exercises' && <fieldset className="byk-fieldset"><legend>Concepts pour lesquels demander des exercices</legend>
          {concepts.filter((c) => c.data.status !== 'merged' && !c.data.trashedAt).length === 0 ? <p className="byk-muted byk-small">Aucun concept dans CORTEX.</p>
            : concepts.filter((c) => c.data.status !== 'merged' && !c.data.trashedAt).map((c) => <label key={c.id} className="byk-radio"><input type="checkbox" checked={conceptIds.includes(c.id)} onChange={(e) => setConceptIds(e.target.checked ? [...conceptIds, c.id] : conceptIds.filter((i) => i !== c.id))} /> {String(c.data.title)}</label>)}
          <p className="byk-small byk-muted">Les exercices reviendront comme propositions « Ajouter une question de rappel », à valider une par une à l'import.</p></fieldset>}
        <label className="byk-field"><span>Question posée à CORE</span><textarea className="byk-input" rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ex. Qu'est-ce qui a freiné ma régularité cette semaine ?" /></label>
        <fieldset className="byk-fieldset"><legend>Données partagées</legend>
          {CATEGORIES.map((c) => <label key={c.id} className="byk-radio"><input type="checkbox" disabled={blocked.includes(c.id)} checked={inc.includes(c.id) && !blocked.includes(c.id)} onChange={(e) => setInc(e.target.checked ? [...inc, c.id] : inc.filter((i) => i !== c.id))} /> {c.label}{blocked.includes(c.id) ? ' (accès désactivé)' : !c.default ? ' (exclu par défaut)' : ''}</label>)}
        </fieldset>
        <details className="byk-more"><summary>Accès de CORE par catégorie ({blocked.length} désactivée(s))</summary>
          <p className="byk-small byk-muted">Une catégorie désactivée est exclue de tout nouveau contexte, même cochée par erreur.</p>
          <div className="byk-fieldset--col">{CATEGORIES.map((c) => <label key={c.id} className="byk-radio"><input type="checkbox" checked={blocked.includes(c.id)} onChange={(e) => toggleBlock(c.id, e.target.checked)} /> Désactiver : {c.label}</label>)}</div>
          {blockMsg && <p className="byk-warning" role="status">{blockMsg}</p>}
        </details>
        {(inc.includes('finance') || inc.includes('body')) && <p className="byk-warning">Tu inclus des données {[inc.includes('finance') && 'financières', inc.includes('body') && 'physiques'].filter(Boolean).join(' et ')} détaillées. Elles seront lisibles par le service qui reçoit ce texte.</p>}
        <p className="byk-small">Aperçu : {counts.join(' · ') || 'aucune donnée'}{preview.pkg.missing.length ? ` · ${preview.pkg.missing.length} donnée(s) manquante(s) signalée(s)` : ''}</p>
        <button className="byk-btn byk-btn--primary" onClick={() => {
          const r = buildPackage({ kind, from, to, question, include: inc, goalId: goalId || null, blocked, conceptIds }, ctx, x);
          setOut({ md: r.markdown, json: JSON.stringify(r.pkg, null, 2), id: r.pkg.packageId });
          void repo.create('core_exchange', { direction: 'out', packageId: r.pkg.packageId, kind, from, to, question: question.trim() || null, included: r.pkg.consent.included, generatedAt: r.pkg.generatedAt });
          setMsg(null);
        }}>Générer le contexte</button>
      </section>
      {out && (
        <section className="byk-card" aria-label="Contexte généré">
          <div className="byk-toolbar">
            <button className="byk-btn byk-btn--primary" onClick={() => void navigator.clipboard.writeText(out.md).then(() => setMsg('Copié : colle-le dans ta conversation CORE.')).catch(() => setMsg('Copie impossible ici : utilise le téléchargement.'))}>Copier pour CORE</button>
            <button className="byk-btn" onClick={() => download(`byakugan-core-${out.id.slice(0, 8)}.md`, out.md, 'text/markdown')}>Télécharger .md</button>
            <button className="byk-btn" onClick={() => download(`byakugan-core-${out.id.slice(0, 8)}.json`, out.json, 'application/json')}>Télécharger .json</button>
          </div>
          {msg && <p className="byk-small" role="status">{msg}</p>}
          <pre className="byk-pre-block">{out.md}</pre>
        </section>
      )}
    </>
  );
}

function Import() {
  const { repo } = useApp();
  const exchanges = useObjects('core_exchange');
  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<ParsedResponse | null>(null);
  const [notJson, setNotJson] = useState(false);
  const [verdicts, setVerdicts] = useState<Record<string, Verdict>>({});
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const analyse = async (t: string) => {
    setMsg(null); setNotJson(false);
    const r = parseResponse(t);
    setParsed(r);
    if (!r) { setNotJson(true); return; }
    const v: Record<string, Verdict> = {};
    for (const p of r.proposals) v[p.id] = await assess(repo, r, p);
    setVerdicts(v); setSel({}); setEdits({});
  };
  const prev = parsed ? exchanges?.find((e) => e.data.direction === 'in' && e.data.responseId === parsed.responseId) : null;
  const mainField = (p: Proposal) => (typeof p.values.title === 'string' ? 'title' : typeof p.values.prompt === 'string' ? 'prompt' : 'text');
  async function applySel() {
    if (!parsed) return;
    const decisions: Record<string, string> = { ...((prev?.data.decisions as Record<string, string>) ?? {}) };
    let n = 0;
    for (const p of parsed.proposals) {
      if (verdicts[p.id]?.state !== 'ready') continue;
      if (sel[p.id]) {
        const f = mainField(p);
        const values: Data = { ...p.values, ...(edits[p.id] != null ? { [f]: edits[p.id] } : {}) };
        if (f === 'text' && values.text == null && p.justification) values.text = p.justification;
        await applyProposal(repo, parsed, p, values); decisions[p.id] = edits[p.id] != null ? 'modified' : 'accepted'; n += 1;
      } else if (!decisions[p.id]) decisions[p.id] = 'rejected';
    }
    await recordImport(repo, parsed, decisions);
    await analyse(text);
    setMsg(`${n} proposition(s) appliquée(s) ; les autres sont enregistrées comme refusées.`);
  }
  return (
    <>
      <section className="byk-card">
        <label className="byk-field"><span>Réponse de CORE (texte ou JSON)</span><textarea className="byk-input" rows={6} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <div className="byk-toolbar">
          <button className="byk-btn byk-btn--primary" onClick={() => void analyse(text)} disabled={!text.trim()}>Analyser</button>
          <label className="byk-btn">Importer un fichier<input type="file" accept=".json,.md,.txt,application/json,text/plain" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void f.text().then((t) => { setText(t); void analyse(t); }); }} /></label>
        </div>
        <p className="byk-muted byk-small">L'analyse ne modifie rien. Les calculs locaux restent prioritaires sur les chiffres d'un texte IA.</p>
      </section>
      {notJson && (
        <section className="byk-card" role="status"><p>Ce texte n'est pas une réponse structurée : aucune proposition à appliquer. Tu peux le conserver comme note, sans autre modification.</p>
          <button className="byk-btn" onClick={() => void repo.create('thought', { text: text.trim(), status: 'inbox', origin: 'core', captureType: 'reflection' }).then(() => { setNotJson(false); setMsg('Conservé dans le SAS comme note.'); })}>Conserver comme note</button></section>
      )}
      {parsed && (
        <section className="byk-card" aria-label="Aperçu de l'import">
          <h2 className="byk-sub">Réponse {parsed.responseId}{parsed.date ? ` · ${parsed.date}` : ''}</h2>
          {prev && <p className="byk-warning">Cette réponse a déjà été importée le {fmtDateTime(String(prev.data.receivedAt))} : les propositions déjà appliquées ne seront pas dupliquées.</p>}
          {parsed.errors.length > 0 && <ul className="byk-list">{parsed.errors.map((e) => <li key={e} className="byk-error">{e}</li>)}</ul>}
          {parsed.synthesis && <Synthesis s={parsed.synthesis} />}
          {parsed.report && <details className="byk-more"><summary>Rapport hebdomadaire</summary><pre className="byk-pre-block">{JSON.stringify(parsed.report, null, 2)}</pre></details>}
          <h3 className="byk-sub">Propositions ({parsed.proposals.length})</h3>
          {parsed.proposals.length === 0 ? <p className="byk-muted">Aucune proposition.</p> : (
            <ul className="byk-cards">{parsed.proposals.map((p) => {
              const v = verdicts[p.id];
              const ready = v?.state === 'ready';
              const f = mainField(p);
              return (
                <li key={p.id} className="byk-card">
                  <label className="byk-radio"><input type="checkbox" disabled={!ready} checked={!!sel[p.id]} onChange={(e) => setSel({ ...sel, [p.id]: e.target.checked })} /> <strong>{OP_LABEL[p.op as Op] ?? p.op}</strong> <span className="byk-badge">{({ ready: 'À examiner', applied: 'Déjà appliquée', refused: 'Refusée', unknown: 'Inconnue', stale: 'Référence périmée', invalid: 'Invalide' })[v?.state ?? 'invalid']}</span></label>
                  {ready && p.op !== 'request_clarification' ? <input className="byk-input" aria-label={`Valeur proposée ${p.id}`} value={edits[p.id] ?? String(p.values[f] ?? p.justification ?? '')} onChange={(e) => setEdits({ ...edits, [p.id]: e.target.value })} />
                    : <p>{String(p.values.title ?? p.values.text ?? p.values.prompt ?? '')}</p>}
                  {p.justification && <p className="byk-small">Justification : {p.justification}</p>}
                  {p.refs && p.refs.length > 0 && <p className="byk-muted byk-small">Références : {p.refs.join(', ')}</p>}
                  {v?.reason && <p className="byk-muted byk-small">{v.reason}</p>}
                </li>
              );
            })}</ul>
          )}
          <div className="byk-toolbar"><button className="byk-btn byk-btn--primary" onClick={() => void applySel()}>Appliquer la sélection</button></div>
          <p className="byk-muted byk-small">Les propositions non cochées sont enregistrées comme refusées. Les créations se font en brouillon avec la provenance CORE.</p>
        </section>
      )}
      {msg && <p className="byk-small" role="status">{msg}</p>}
    </>
  );
}

function Synthesis({ s }: { s: Data }) {
  const arr = (k: string) => (Array.isArray(s[k]) ? (s[k] as unknown[]) : []);
  return (
    <div>
      {arr('facts').length > 0 && <><h3 className="byk-sub">Faits observés</h3><ul className="byk-list">{arr('facts').map((f, i) => { const o = (f && typeof f === 'object' ? f : { text: f }) as { text?: string; refs?: string[] }; return <li key={i}>{String(o.text ?? '')}{o.refs?.length ? <span className="byk-muted byk-small"> · réf. {o.refs.join(', ')}</span> : null}</li>; })}</ul></>}
      {arr('hypotheses').length > 0 && <><h3 className="byk-sub">Hypothèses (non vérifiées)</h3><ul className="byk-list">{arr('hypotheses').map((h, i) => <li key={i}>{String(h)}</li>)}</ul></>}
      {arr('limits').length > 0 && <><h3 className="byk-sub">Limites</h3><ul className="byk-list">{arr('limits').map((h, i) => <li key={i}>{String(h)}</li>)}</ul></>}
      {s.recommendation ? <p><strong>Recommandation :</strong> {String(s.recommendation)}</p> : null}
    </div>
  );
}

function HistoryView() {
  const ex = useObjects('core_exchange');
  if (!ex) return <p className="byk-muted">Chargement…</p>;
  const sorted = [...ex].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <section className="byk-card">
      {sorted.length === 0 ? <p className="byk-muted">Aucun échange. Commence par un <Link to="/nexus">export</Link>.</p> : (
        <ul className="byk-list">{sorted.map((e) => (
          <li key={e.id}>{e.data.direction === 'out'
            ? <>Export · {CONTEXT_KINDS.find((k) => k.id === e.data.kind)?.label ?? String(e.data.kind)} · {fmtDay(String(e.data.from))} – {fmtDay(String(e.data.to))} · {fmtDateTime(String(e.data.generatedAt))}</>
            : <>Import · réponse {String(e.data.responseId)} · {Object.values((e.data.decisions as Record<string, string>) ?? {}).filter((d) => d !== 'rejected').length}/{String(e.data.proposalCount)} appliquée(s) · {fmtDateTime(String(e.data.receivedAt))}
              {e.data.synthesis || e.data.report ? <details className="byk-more"><summary>Synthèse et rapport (consultables hors ligne)</summary>{e.data.synthesis ? <Synthesis s={e.data.synthesis as Data} /> : null}{e.data.report ? <pre className="byk-pre-block">{JSON.stringify(e.data.report, null, 2)}</pre> : null}</details> : null}</>}
          </li>))}</ul>
      )}
    </section>
  );
}
