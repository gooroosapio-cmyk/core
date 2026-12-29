import { useCallback, useRef, useState } from 'react';
import { Dialog, Icon, MenuPanel, useCompact, type IconName, type MenuItem } from './primitives';

/** Pastille rapide (écran compact) : un raccourci vers un filtre courant. */
export interface QuickFilter { label: string; on: boolean; onSelect: () => void }

export interface FilterOption { value: string; label: string; count?: number }
export interface FilterFamily {
  key: string;
  label: string;
  icon?: IconName;
  /** Valeur choisie ; '' = aucun filtre. */
  value: string;
  options: FilterOption[];
  onChange: (v: string) => void;
  /** Famille d'affichage (tri…) : jamais comptée comme filtre actif ni effacée. */
  display?: boolean;
}

/**
 * Barre de filtres sur UNE ligne défilante : chaque famille est une puce qui ouvre ses choix ;
 * les filtres actifs passent en tête avec ×, suivis de « Tout effacer ».
 * Dans une famille, un seul choix ; entre familles, toutes les conditions s'appliquent (ET).
 */
export function FilterBar(props: { families: FilterFamily[]; label?: string; count?: number; onClearAll?: () => void; quick?: QuickFilter[] }) {
  const compact = useCompact();
  if (compact && props.quick) return <CompactFilters {...props} quick={props.quick} />;
  return <FilterRow {...props} />;
}

/**
 * Écran compact : 3 pastilles rapides et un bouton « Filtres · N » qui ouvre une feuille avec toutes les familles
 * (au lieu d'une rangée de 8 puces qui sort de l'écran).
 */
function CompactFilters({ families, label = 'Filtres', count, onClearAll, quick }: { families: FilterFamily[]; label?: string; count?: number; onClearAll?: () => void; quick: QuickFilter[] }) {
  const [sheet, setSheet] = useState(false);
  const active = families.filter((f) => !f.display && f.value !== '');
  return (
    <div className="byk-fbar byk-fbar--compact" role="group" aria-label={label}>
      <div className="byk-fbar__row">
        {quick.map((q) => (
          <button key={q.label} type="button" className={`byk-fchip byk-fchip__btn byk-fquick ${q.on ? 'is-on' : ''}`} aria-pressed={q.on} onClick={q.onSelect}>{q.label}</button>
        ))}
        <button type="button" className={`byk-fchip byk-fchip__btn byk-fquick ${active.length ? 'is-on' : ''}`} aria-haspopup="dialog" onClick={() => setSheet(true)}>
          <Icon name="filter" size={15} /><span>Filtres{active.length ? ` · ${active.length}` : ''}</span>
        </button>
      </div>
      {count !== undefined && active.length > 0 && <p className="byk-fbar__count" role="status">{count} résultat{count > 1 ? 's' : ''}</p>}
      {sheet && (
        <Dialog title="Filtres" onClose={() => setSheet(false)} footer={<>
          {onClearAll && <button type="button" className="byk-btn" disabled={!active.length} onClick={onClearAll}>Tout effacer</button>}
          <button type="button" className="byk-btn byk-btn--accent" onClick={() => setSheet(false)}>{count !== undefined ? `Voir ${count} résultat${count > 1 ? 's' : ''}` : 'Fermer'}</button>
        </>}>
          {families.map((f) => (
            <fieldset key={f.key} className="byk-fsheet">
              <legend className="byk-fsheet__label">{f.icon && <Icon name={f.icon} size={15} />}{f.label}</legend>
              <div className="byk-fsheet__opts">
                {!f.display && <button type="button" className={`byk-chip ${f.value === '' ? 'is-on' : ''}`} aria-pressed={f.value === ''} onClick={() => f.onChange('')}>Tous</button>}
                {f.options.map((o) => (
                  <button key={o.value} type="button" className={`byk-chip ${f.value === o.value ? 'is-on' : ''}`} aria-pressed={f.value === o.value} onClick={() => f.onChange(o.value)}>
                    {o.label}{o.count !== undefined ? <small> {o.count}</small> : null}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
        </Dialog>
      )}
    </div>
  );
}

function FilterRow({ families, label = 'Filtres', count, onClearAll }: { families: FilterFamily[]; label?: string; count?: number; onClearAll?: () => void }) {
  const [open, setOpen] = useState<{ key: string; at: { x: number; y: number; bottom: number; right: number } } | null>(null);
  const btns = useRef(new Map<string, HTMLButtonElement>());
  const active = families.filter((f) => !f.display && f.value !== '');
  const ordered = [...active, ...families.filter((f) => f.display || f.value === '')];
  const close = useCallback(() => setOpen(null), []);
  const fam = open ? families.find((f) => f.key === open.key) : undefined;
  const items: MenuItem[] = fam ? [
    ...(!fam.display ? [{ label: `${fam.value === '' ? '✓ ' : ''}Tous`, onSelect: () => fam.onChange('') }] : []),
    ...fam.options.map((o) => ({ label: `${fam.value === o.value ? '✓ ' : ''}${o.label}${o.count !== undefined ? ` (${o.count})` : ''}`, onSelect: () => fam.onChange(o.value) })),
  ] : [];
  return (
    <div className="byk-fbar" role="group" aria-label={label}>
      <div className="byk-fbar__row">
        {ordered.map((f) => {
          const on = !f.display && f.value !== '';
          const cur = f.options.find((o) => o.value === f.value);
          return (
            <span key={f.key} className={`byk-fchip ${on ? 'is-on' : ''} ${f.display ? 'is-display' : ''}`}>
              <button ref={(el) => { if (el) btns.current.set(f.key, el); }} type="button" className="byk-fchip__btn" aria-haspopup="menu" aria-expanded={open?.key === f.key}
                onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setOpen((o) => (o?.key === f.key ? null : { key: f.key, at: { x: r.left, y: r.top, bottom: r.bottom, right: r.left + 248 } })); }}>
                {f.icon && <Icon name={f.icon} size={15} />}
                <span>{on || f.display ? <>{f.label} : <strong>{cur?.label ?? f.value}</strong></> : f.label}</span>
                <Icon name="chevron-down" size={14} />
              </button>
              {on && <button type="button" className="byk-fchip__x" aria-label={`Retirer le filtre ${f.label}`} onClick={() => f.onChange('')}><Icon name="close" size={14} /></button>}
            </span>
          );
        })}
        {active.length > 0 && onClearAll && <button type="button" className="byk-fchip byk-fchip--clear" onClick={(e) => { onClearAll(); e.currentTarget.parentElement?.scrollTo({ left: 0, behavior: 'smooth' }); }}>Tout effacer</button>}
      </div>
      {count !== undefined && active.length > 0 && <p className="byk-fbar__count" role="status">{count} résultat{count > 1 ? 's' : ''}</p>}
      {open && fam && <MenuPanel label={fam.label} items={items} at={open.at} onClose={close} anchor={btns.current.get(fam.key)} />}
    </div>
  );
}
