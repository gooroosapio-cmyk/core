import type { Goal } from '../data/types';
import { fmtValue, type ActionProgress, type ResultProgress } from '../domain/goals';

const pctText = (p: number) => `${p.toLocaleString('fr-FR', { maximumFractionDigits: p < 10 && p > -10 ? 1 : 0 })} %`;

function Bar({ label, value, text, kind }: { label: string; value: number; text: string; kind: 'result' | 'actions' }) {
  return (
    <div className="byk-gbar">
      <div className="byk-gbar__head"><span className="byk-gbar__label">{label}</span><span className="byk-gbar__value">{text}</span></div>
      <div className={`byk-gbar__track byk-gbar__track--${kind}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)} aria-valuetext={text}>
        <span className="byk-gbar__fill" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

/** Progression réelle (indicateur). Jamais fusionnée avec la progression des actions. */
export function ResultBar({ goal, p }: { goal: Goal; p: ResultProgress }) {
  if (p.kind === 'config') return <p className="byk-gwarn" role="alert">Progression réelle : valeurs initiale et cible identiques. Corrige la configuration de l'indicateur.</p>;
  if (p.kind === 'incomplete') return <p className="byk-gbar__none"><span className="byk-gbar__label">Progression réelle</span> · indicateur à configurer (valeurs initiale et cible)</p>;
  // En recul (objectif de maintien, par exemple) : « 75 / 85 kg · − 2 depuis le départ », plus lisible qu'un pourcentage négatif.
  if (p.pct < 0 && goal.initial !== null) {
    const diff = p.current - goal.initial;
    return <Bar kind="result" label="Progression réelle" value={p.bar} text={`${fmtValue(p.current, goal)} / ${fmtValue(goal.target, goal)} · ${diff < 0 ? '−' : '+'} ${fmtValue(Math.abs(diff), goal)} depuis le départ`} />;
  }
  const extra = p.pct > 100 ? ' (cible dépassée)' : '';
  return <Bar kind="result" label="Progression réelle" value={p.bar} text={`${pctText(p.pct)}${extra} · ${fmtValue(p.current, goal)} / ${fmtValue(goal.target, goal)}`} />;
}

export function ActionBar({ p }: { p: ActionProgress }) {
  if (p.kind === 'none') return <p className="byk-gbar__none"><span className="byk-gbar__label">Progression des actions</span> · aucune action pour l’instant</p>;
  return <Bar kind="actions" label="Progression des actions" value={p.pct} text={`${pctText(p.pct)} · ${p.done} tâche${p.done > 1 ? 's' : ''} terminée${p.done > 1 ? 's' : ''} sur ${p.total}`} />;
}
